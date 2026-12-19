using System.Net;
using System.Text.Json;
using ClickHouse.Client.ADO;
using Microsoft.Extensions.Options;
using Tarantula.Application.Abstractions;
using Tarantula.Domain.Events;
using Tarantula.Infrastructure.ClickHouse;

namespace Tarantula.Infrastructure.Tests;

/// <summary>
/// Run with TARANTULA_TEST_CLICKHOUSE pointing to an isolated local ClickHouse. The test creates
/// and drops its own database, and checks the real report SQL against a small event fixture.
/// </summary>
public sealed class AnalyticsFixtureTests
{
    [Fact]
    public async Task Historical_reports_match_the_event_fixture()
    {
        var connectionString = Environment.GetEnvironmentVariable("TARANTULA_TEST_CLICKHOUSE");
        if (string.IsNullOrWhiteSpace(connectionString)) return;

        var options = Options.Create(new ClickHouseOptions
        {
            ConnectionString = connectionString,
            Database = $"tk_fixture_{Guid.NewGuid():N}"
        });
        var http = new TestHttpClientFactory();
        using var connection = new ClickHouseConnection(connectionString, http.CreateClient("clickhouse"));
        await connection.OpenAsync();
        try
        {
            foreach (var statement in ClickHouseSchema.Statements(options.Value))
            {
                using var command = connection.CreateCommand();
                command.CommandText = statement;
                await command.ExecuteNonQueryAsync();
            }

            var now = DateTimeOffset.UtcNow.AddMinutes(-2);
            var events = new[]
            {
                Event("$pageview", "a1", "s1", now, "https://app.pastil.pet/?utm_source=google&utm_medium=cpc&utm_campaign=launch"),
                Event("$click", "a1", "s1", now.AddSeconds(1)),
                Event("view_item", "a1", "s1", now.AddSeconds(2), properties: new { items = new[] { new { item_id = "42", quantity = 1 } } }),
                Event("add_to_cart", "a1", "s1", now.AddSeconds(3), properties: new { items = new[] { new { item_id = "42", quantity = 2 } } }),
                Event("begin_checkout", "a1", "s1", now.AddSeconds(4)),
                Event("purchase", "a1", "s1", now.AddSeconds(5), properties: new { value = 1000, currency = "IRT", items = new[] { new { item_id = "42", quantity = 2 } } }),
                Event("$pageview", "a2", "s2", now, "https://app.pastil.pet/store", "https://example.com/article"),
                Event("$pageview", "a3", "s3", now, "https://app.pastil.pet/"),
                Event("$campaign", "a3", "s3", now.AddSeconds(1), properties: new { utm_source = "instagram", utm_medium = "social", utm_campaign = "sale" }),
                Event("refund", "a3", "s3", now.AddSeconds(2), properties: new { value = 200, currency = "IRT" }),
                Event("$pageview", "a1", "s4", now, "https://app.pastil.pet/"),
                Event("$heartbeat", "a1", "s4", now.AddSeconds(1)),
                Event("$pageview", "a4", "s5", now),
                // A normal SDK batch gives both rows the same received_at. Occurrence breaks the tie.
                Event("$pageview", "a5", "s6", now.AddSeconds(-1), "https://app.pastil.pet/", "https://first.example/article") with { ReceivedAt = now },
                Event("$pageview", "a5", "s6", now, "https://app.pastil.pet/store", "https://app.pastil.pet/"),
            };
            await new ClickHouseEventStore(http, options).AppendAsync(events, default);

            var acquisition = await new ClickHouseAcquisitionReader(http, options).GetAsync("fixture", 7, default);
            Assert.Equal(6, acquisition.Sum(item => item.Sessions));
            Assert.Equal(2, acquisition.Where(item => item.Kind == "campaign").Sum(item => item.Sessions));
            Assert.Equal(2, acquisition.Where(item => item.Kind == "referral").Sum(item => item.Sessions));
            Assert.Equal(1, acquisition.Single(item => item.Source == "first.example").Sessions);
            Assert.Equal(2, acquisition.Where(item => item.Kind == "direct").Sum(item => item.Sessions));

            var commerce = await new ClickHouseEcommerceReader(http, options).GetAsync("fixture", 7, default);
            Assert.Equal(1, commerce.ItemViews);
            Assert.Equal(1, commerce.CartAdds);
            Assert.Equal(1, commerce.Checkouts);
            Assert.Equal(1, commerce.Purchases);
            Assert.Equal(1, commerce.Refunds);
            Assert.Equal(1, commerce.PurchasingSessions);
            Assert.Equal(1000, commerce.Revenue.Single().PurchaseValue);
            Assert.Equal(200, commerce.Revenue.Single().RefundValue);
            Assert.Equal(new EcommerceItem("42", 2), commerce.TopItems.Single());

            var goal = await new ClickHouseGoalReader(http, options).GetAsync("fixture", 7, "purchase", default);
            Assert.Equal(6, goal.Sessions);
            Assert.Equal(1, goal.Conversions);
            Assert.Equal(1, goal.ConvertingSessions);

            var interactions = await new ClickHouseEventAnalyticsReader(http, options).GetAsync("fixture", 7, null, default);
            Assert.Equal(5, interactions.Users);
            Assert.Equal(6, interactions.Sessions);
            Assert.Equal(7, interactions.PageViews);
            Assert.Equal(14, interactions.Events);
        }
        finally
        {
            using var command = connection.CreateCommand();
            command.CommandText = $"DROP DATABASE IF EXISTS {options.Value.Database}";
            await command.ExecuteNonQueryAsync();
        }
    }

    private static TrackedEvent Event(string rawName, string anonymousId, string sessionId,
        DateTimeOffset at, string? url = null, string? referrer = null, object? properties = null)
    {
        Assert.True(EventName.TryCreate(rawName, out var name));
        return new TrackedEvent
        {
            Id = Guid.NewGuid(), ProjectId = "fixture", Name = name,
            OccurredAt = at, ReceivedAt = at, AnonymousId = anonymousId, SessionId = sessionId,
            Url = url, Referrer = referrer, Consent = ConsentLevel.Analytics,
            PropertiesJson = properties is null ? "{}" : JsonSerializer.Serialize(properties)
        };
    }

    private sealed class TestHttpClientFactory : IHttpClientFactory
    {
        public HttpClient CreateClient(string name) => new(new HttpClientHandler { AutomaticDecompression = DecompressionMethods.All });
    }
}
