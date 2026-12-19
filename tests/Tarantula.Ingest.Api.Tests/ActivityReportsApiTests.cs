using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace Tarantula.Ingest.Api.Tests;

public sealed class ActivityReportsApiTests(CollectApiTests.Factory factory) : IClassFixture<CollectApiTests.Factory>
{
    [Fact]
    public async Task Passes_goal_and_page_to_reader_and_includes_zero_event_days()
    {
        using var client = factory.CreateClient();
        const string url = "/v1/behavior/events?days=7&page=%2Fservice%2F%3Aid&goal=booking_paid";
        using var denied = await client.GetAsync(url);
        Assert.Equal(HttpStatusCode.Unauthorized, denied.StatusCode);

        client.DefaultRequestHeaders.Add("X-Tarantula-Read-Key", "rk_dev_local_only_secret");
        using var invalid = await client.GetAsync("/v1/behavior/events?days=7&goal=%24heartbeat");
        Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);

        var report = await client.GetFromJsonAsync<JsonElement>(url);
        Assert.Equal("/service/:id", factory.Activity.Page);
        Assert.Equal("booking_paid", factory.Activity.Goal);
        var daily = report.GetProperty("daily");
        Assert.Equal(8, daily.GetArrayLength());
        Assert.Equal(0, daily[0].GetProperty("counts").GetProperty("events").GetInt64());
        Assert.Equal(9, daily[7].GetProperty("counts").GetProperty("events").GetInt64());
        Assert.Equal(1, report.GetProperty("totals").GetProperty("goalSessions").GetInt64());
    }

    [Fact]
    public async Task Distinguishes_zero_return_from_an_incomplete_return_day()
    {
        using var client = factory.CreateClient();
        client.DefaultRequestHeaders.Add("X-Tarantula-Read-Key", "rk_dev_local_only_secret");
        var report = await client.GetFromJsonAsync<JsonElement>("/v1/behavior/retention?days=7");
        var cohorts = report.GetProperty("cohorts");
        Assert.Equal(8, cohorts.GetArrayLength());
        var first = cohorts[0].GetProperty("returning");
        Assert.Equal(4, first[0].GetInt64());
        Assert.Equal(2, first[1].GetInt64());
        Assert.Equal(0, first[2].GetInt64());
        Assert.Equal(JsonValueKind.Null, first[5].ValueKind);
        var today = cohorts[7].GetProperty("returning");
        Assert.Equal(5, today[0].GetInt64());
        Assert.Equal(JsonValueKind.Null, today[1].ValueKind);
    }

    [Fact]
    public async Task Returns_a_trace_reference_when_the_reader_times_out()
    {
        using var client = factory.CreateClient();
        client.DefaultRequestHeaders.Add("X-Tarantula-Read-Key", "rk_dev_local_only_secret");
        factory.Activity.FailRead = true;
        try
        {
            using var response = await client.GetAsync("/v1/behavior/events?days=7");
            Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
            Assert.NotEmpty(response.Headers.GetValues("X-Tarantula-Request-Id").Single());
            var body = await response.Content.ReadFromJsonAsync<JsonElement>();
            Assert.Equal("journey_read_timeout", body.GetProperty("error").GetString());
        }
        finally { factory.Activity.FailRead = false; }
    }

    [Fact]
    public async Task Filters_vendor_profiles_by_kind_and_keeps_link_entries_separate_from_page_views()
    {
        using var client = factory.CreateClient();
        client.DefaultRequestHeaders.Add("X-Tarantula-Read-Key", "rk_dev_local_only_secret");
        using var invalid = await client.GetAsync("/v1/behavior/vendor-traffic?vendor=store:10%2Fexample");
        Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);

        var report = await client.GetFromJsonAsync<JsonElement>("/v1/behavior/vendor-traffic?vendor=store:10&days=30");
        Assert.Equal("/store/petshop/10", factory.Activity.Profile);
        Assert.Equal(9, report.GetProperty("pageViews").GetInt64());
        Assert.Equal(7, report.GetProperty("linkEntries").GetInt64());
        Assert.Equal(4, report.GetProperty("links")[0].GetProperty("visitors").GetInt64());
    }
}
