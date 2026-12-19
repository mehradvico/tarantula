using System.Diagnostics;
using System.Net;
using System.Text.Json;
using ClickHouse.Client.ADO;
using Microsoft.Extensions.Options;
using Tarantula.Domain.Events;
using Tarantula.Infrastructure.ClickHouse;
using Xunit.Abstractions;

namespace Tarantula.Infrastructure.Tests;

public sealed class Phase2CapacityTests(ITestOutputHelper output)
{
    // Explicit opt-in: the fixture only accepts the dedicated local test port.
    [CapacityFact]
    public async Task Reports_match_100k_events_within_five_seconds_each()
    {
        var connectionString = Environment.GetEnvironmentVariable("TARANTULA_TEST_CLICKHOUSE")!;
        var builder = new ClickHouseConnectionStringBuilder(connectionString);
        Assert.Contains(builder.Host, new[] { "127.0.0.1", "localhost" });
        Assert.Equal(18123, builder.Port);
        var options = Options.Create(new ClickHouseOptions { ConnectionString = connectionString, Database = $"tk_capacity_{Guid.NewGuid():N}" });
        var http = new HttpFactory();
        using var connection = new ClickHouseConnection(connectionString, http.CreateClient("fixture"));
        await connection.OpenAsync();
        try
        {
            foreach (var sql in ClickHouseSchema.Statements(options.Value))
            { using var command = connection.CreateCommand(); command.CommandText = sql; await command.ExecuteNonQueryAsync(); }
            var batch = new List<TrackedEvent>(5000);
            var store = new ClickHouseEventStore(http, options);
            var now = DateTimeOffset.UtcNow;
            for (var i = 0; i < 10000; i++)
            {
                var at = now.AddDays(-(i % 28 + 1));
                for (var step = 0; step < 10; step++)
                {
                    var name = step switch
                    {
                        0 or 2 or 3 or 7 or 9 => "$pageview",
                        1 => "view_item", 4 => "view_item_list",
                        5 when i % 2 == 0 => "add_to_cart",
                        6 when i % 4 == 0 => "begin_checkout",
                        8 when i % 10 == 0 => "$vendor_referral", _ => "$scroll"
                    };
                    var page = step switch { 0 => "/", 2 => "/store", 3 => "/store/products/99",
                        7 => i % 2 == 0 ? "/store/basket" : "/profile", 8 or 9 => "/store/petshop/12-test", _ => null };
                    var properties = name switch
                    {
                        "view_item" or "view_item_list" => JsonSerializer.Serialize(new { items = new[] { new { item_id = "99", item_type = "product", vendor_id = "12", quantity = 1 } } }),
                        "add_to_cart" => JsonSerializer.Serialize(new { items = new[] { new { item_id = "501", item_type = "product_item", vendor_id = "12", quantity = 1 } } }),
                        "$vendor_referral" => "{\"vendor_ref\":\"store:12\",\"link_id\":\"capacity-link\"}", _ => "{}"
                    };
                    Assert.True(EventName.TryCreate(name, out var eventName));
                    batch.Add(new TrackedEvent { Id = Guid.NewGuid(), ProjectId = "capacity", Name = eventName,
                        AnonymousId = $"visitor-{i}", SessionId = $"session-{i % 500}",
                        OccurredAt = at.AddSeconds(step), ReceivedAt = at.AddSeconds(step), Consent = ConsentLevel.Analytics,
                        Url = page is null ? null : $"https://app.pastil.pet{page}", PropertiesJson = properties });
                }
                if (batch.Count == 5000) { await store.AppendAsync(batch, default); batch.Clear(); }
            }
            var reader = new ClickHouseBehaviorReportsReader(http, options);
            var funnel = await Measure("funnel", () => reader.FunnelAsync("capacity", 30, ["view_item", "add_to_cart", "begin_checkout"], 60, default));
            Assert.Equal(new long[] { 10000, 5000, 2500 }, funnel.Steps.Select(x => x.Sessions));
            var paths = await Measure("paths", () => reader.PathsAsync("capacity", 30, default));
            Assert.Equal(10000, paths.Sessions); Assert.Equal(40000, paths.Transitions.Sum(x => x.Traversals));
            var audience = await Measure("audience", () => reader.AudienceAsync("capacity", 30, ["view_item", "add_to_cart"], "all", 1, default));
            Assert.Equal(10000, audience.AllVisitors); Assert.Equal(5000, audience.Visitors);
            var retention = await Measure("retention", () => reader.RetentionAsync("capacity", 30, default));
            Assert.Equal(10000, retention.Cohorts.Sum(x => x.Visitors));
            var traffic = await Measure("vendor-traffic", () => new ClickHouseVendorTrafficReader(http, options).GetAsync("capacity", 30, "store:12", "^/store/petshop/12(-[^/]*)?(/.*)?$", default));
            Assert.Equal(10000, traffic.PageViews); Assert.Equal(1000, traffic.ReferralEntries);
            var attribution = await Measure("vendor-attribution", () => new ClickHouseVendorAttributionActivityReader(http, options).GetAsync("capacity", 30, "12", default));
            Assert.Equal(10000, Assert.Single(attribution, x => x.ReferenceId == "99").Impressions);
            Assert.Equal(5000, Assert.Single(attribution, x => x.ReferenceId == "501").CartAdds);
            var products = await Measure("product-activity", () => new ClickHouseProductActivityReader(http, options).GetAsync("capacity", 30, default));
            Assert.All(products, x => Assert.Equal("12", x.VendorId));
            Assert.Equal(10000, Assert.Single(products, x => x.ReferenceId == "99").Views);
            var bi = new Tarantula.Infrastructure.Reporting.BiReportReader(http, options,
                Options.Create(new Tarantula.Infrastructure.Pastil.PastilOptions()),
                Microsoft.Extensions.Logging.Abstractions.NullLogger<Tarantula.Infrastructure.Reporting.BiReportReader>.Instance);
            var aggregate = await Measure("BI aggregate total", () => bi.ReadAsync("capacity",
                new Tarantula.Application.Reporting.BiQuerySpec("events",30,[],["events","users","sessions"],[],"events"), DateTimeOffset.UtcNow, default));
            Assert.True(aggregate.Available);
            var total = Assert.Single(aggregate.Rows);
            Assert.Equal(100000,total.Measures["events"]); Assert.Equal(10000,total.Measures["users"]); Assert.Equal(10000,total.Measures["sessions"]);

        }
        finally
        { using var command = connection.CreateCommand(); command.CommandText = $"DROP DATABASE IF EXISTS {options.Value.Database}"; await command.ExecuteNonQueryAsync(); }
    }

    private async Task<T> Measure<T>(string name, Func<Task<T>> query)
    {
        var timer = Stopwatch.StartNew(); var result = await query(); timer.Stop();
        output.WriteLine($"{name}: {timer.Elapsed.TotalMilliseconds:F0} ms; 100000 events, 10000 visitors, 30-day window");
        Assert.True(timer.Elapsed < TimeSpan.FromSeconds(5), $"{name} exceeded the fixture's 5-second budget: {timer.Elapsed}");
        return result;
    }
    private sealed class HttpFactory : IHttpClientFactory
    { public HttpClient CreateClient(string name) => new(new HttpClientHandler { AutomaticDecompression = DecompressionMethods.All }); }
}

public sealed class CapacityFactAttribute : FactAttribute
{
    public CapacityFactAttribute()
    { if (string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("TARANTULA_TEST_CLICKHOUSE"))) Skip = "Set TARANTULA_TEST_CLICKHOUSE to the isolated localhost:18123 test server."; }
}
