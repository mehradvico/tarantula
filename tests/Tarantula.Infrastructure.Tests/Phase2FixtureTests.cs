using System.Net;
using System.Text.Json;
using ClickHouse.Client.ADO;
using Microsoft.Extensions.Options;
using Tarantula.Domain.Events;
using Tarantula.Infrastructure.ClickHouse;

namespace Tarantula.Infrastructure.Tests;

public sealed class Phase2FixtureTests
{
    // Uses an isolated database, never the deployed project's event table. Not executed automatically.
    [Fact]
    public async Task Advanced_reports_keep_order_identity_vendor_and_completed_day_boundaries()
    {
        var connectionString = Environment.GetEnvironmentVariable("TARANTULA_TEST_CLICKHOUSE");
        if (string.IsNullOrWhiteSpace(connectionString)) return;
        var options = Options.Create(new ClickHouseOptions { ConnectionString = connectionString, Database = $"tk_phase2_{Guid.NewGuid():N}" });
        var http = new HttpFactory();
        using var connection = new ClickHouseConnection(connectionString, http.CreateClient("fixture"));
        await connection.OpenAsync();
        try
        {
            foreach (var sql in ClickHouseSchema.Statements(options.Value))
            { using var command = connection.CreateCommand(); command.CommandText = sql; await command.ExecuteNonQueryAsync(); }
            var at = DateTimeOffset.UtcNow.AddHours(-4);
            var tehran = TimeZoneInfo.FindSystemTimeZoneById("Asia/Tehran");
            var today = TimeZoneInfo.ConvertTime(DateTimeOffset.UtcNow, tehran).Date;
            var first = new DateTimeOffset(today.AddDays(-14).AddHours(8), TimeSpan.FromHours(3.5));
            var events = new List<TrackedEvent>
            {
                E("$pageview", "alpha", "shared", at, "/"),
                E("view_item", "alpha", "shared", at.AddSeconds(1), properties: new { items = new[] { new { item_id = "99", item_type = "product", vendor_id = "12", quantity = 1 } } }),
                E("view_item_list", "alpha", "shared", at.AddSeconds(1), properties: new { items = new[] { new { item_id = "99", item_type = "product", vendor_id = "12", quantity = 1 } } }),
                E("$pageview", "alpha", "shared", at.AddSeconds(2), "/store/petshop/12-name"),
                E("$pageview", "alpha", "shared", at.AddSeconds(3), "/store/petshop/12-name"),
                E("add_to_cart", "alpha", "shared", at.AddSeconds(4), properties: new { items = new[] { new { item_id = "501", item_type = "product_item", quantity = 2 } } }),
                E("$pageview", "alpha", "shared", at.AddSeconds(5), "/store/basket"),
                E("begin_checkout", "alpha", "shared", at.AddSeconds(6)),
                E("$vendor_referral", "alpha", "shared", at.AddSeconds(2), "/store/petshop/12-name", new { vendor_ref = "store:12", link_id = "link-a" }),
                E("view_item", "beta", "shared", at),
                E("$pageview", "beta", "shared", at.AddSeconds(1), "/store/petshop/123-other"),
                E("$vendor_referral", "beta", "shared", at, "/store/petshop/123-other", new { vendor_ref = "store:12", link_id = "link-a" }),
                E("add_to_cart", "gamma", "shared", at.AddSeconds(1)),
                E("begin_checkout", "gamma", "shared", at.AddSeconds(2)),
                E("add_to_cart", "delta", "out-of-order", at),
                E("view_item", "delta", "out-of-order", at.AddSeconds(1)),
                E("view_item", "epsilon", "late", at),
                E("add_to_cart", "epsilon", "late", at.AddMinutes(90)),
                E("view_item", "zeta", "tie", at),
                E("add_to_cart", "zeta", "tie", at),
                E("$pageview", "cohort-a", "old-a", first, "/"),
                E("$pageview", "cohort-a", "return-a", first.AddDays(1), "/"),
                E("$pageview", "cohort-b", "old-b", first, "/"),
                E("$heartbeat", "cohort-b", "heartbeat", first.AddDays(1)),
                E("view_item", "outsider", "other", at) with { ProjectId = "other-project" },
                E("add_to_cart", "outsider", "other", at.AddSeconds(1)) with { ProjectId = "other-project" },
            };
            await new ClickHouseEventStore(http, options).AppendAsync(events, default);
            var reader = new ClickHouseBehaviorReportsReader(http, options);
            var funnel = await reader.FunnelAsync("fixture", 7, ["view_item", "add_to_cart", "begin_checkout"], 60, default);
            Assert.Equal(5, funnel.StartedSessions); Assert.Equal(1, funnel.CompletedSessions);
            Assert.Equal(new long[] { 5, 1, 1 }, funnel.Steps.Select(step => step.Sessions));
            var paths = await reader.PathsAsync("fixture", 7, default);
            Assert.Equal(2, paths.Sessions); Assert.Equal(2, paths.Transitions.Count);
            Assert.All(paths.Transitions, edge => Assert.Equal(1, edge.Traversals));
            Assert.Contains(paths.Exits, row => row.Page == "/store/basket" && row.Sessions == 1);
            var audience = await reader.AudienceAsync("fixture", 7, ["view_item", "add_to_cart"], "all", 1, default);
            Assert.Equal(4, audience.Visitors); Assert.Equal(6, audience.AllVisitors);
            var retention = await reader.RetentionAsync("fixture", 30, default);
            var cohort = Assert.Single(retention.Cohorts, row => row.Day == first.ToString("yyyy-MM-dd"));
            Assert.Equal(2, cohort.Visitors);
            Assert.Equal(0.5, cohort.Cells.Single(cell => cell.Offset == 1).Rate);
            Assert.Null(cohort.Cells.Single(cell => cell.Offset == 14).Rate);
            var traffic = await new ClickHouseVendorTrafficReader(http, options)
                .GetAsync("fixture", 7, "store:12", "^/store/petshop/12(-[^/]*)?(/.*)?$", default);
            Assert.Equal(2, traffic.PageViews); Assert.Equal(1, traffic.Visitors); Assert.Equal(1, traffic.ReferralEntries);
            Assert.Equal("link-a", Assert.Single(traffic.Links).LinkId);
            var productActivity = await new ClickHouseVendorAttributionActivityReader(http, options).GetAsync("fixture", 7, "12", default);
            var product = Assert.Single(productActivity, row => row.ReferenceId == "99");
            Assert.Equal(1, product.Impressions); Assert.Equal(1, product.Views);
            var cart = Assert.Single(productActivity, row => row.ReferenceId == "501");
            Assert.Equal(1, cart.CartAdds); Assert.Equal(2, cart.CartUnits);
        }
        finally
        { using var command = connection.CreateCommand(); command.CommandText = $"DROP DATABASE IF EXISTS {options.Value.Database}"; await command.ExecuteNonQueryAsync(); }
    }

    private static TrackedEvent E(string value, string anonymous, string session, DateTimeOffset at, string? page = null, object? properties = null)
    {
        Assert.True(EventName.TryCreate(value, out var name));
        return new TrackedEvent { Id = Guid.NewGuid(), ProjectId = "fixture", Name = name, OccurredAt = at, ReceivedAt = at,
            AnonymousId = anonymous, SessionId = session, Url = page is null ? null : $"https://app.pastil.pet{page}",
            Consent = ConsentLevel.Analytics, PropertiesJson = properties is null ? "{}" : JsonSerializer.Serialize(properties) };
    }
    private sealed class HttpFactory : IHttpClientFactory
    { public HttpClient CreateClient(string name) => new(new HttpClientHandler { AutomaticDecompression = DecompressionMethods.All }); }
}
