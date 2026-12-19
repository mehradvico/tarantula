using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Tarantula.Application.Abstractions;

namespace Tarantula.Ingest.Api.Tests;

public sealed class BehaviorToolsApiTests(CollectApiTests.Factory factory) : IClassFixture<CollectApiTests.Factory>
{
    [Theory]
    [InlineData("/v1/behavior/sessions")]
    [InlineData("/v1/behavior/heatmap")]
    [InlineData("/v1/behavior/funnel")]
    [InlineData("/v1/project")]
    public async Task Private_reports_reject_write_keys(string endpoint)
    {
        using var client = factory.CreateClient();
        client.DefaultRequestHeaders.Add("X-Tarantula-Read-Key", "tk_dev_local_only");
        using var response = await client.GetAsync(endpoint);
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Configurable_funnel_accepts_a_later_attempt_and_rejects_simultaneous_stages()
    {
        var now = DateTimeOffset.UtcNow;
        factory.Journey.Events =
        [
            Event("a", "view_item", -130), Event("a", "view_item", -85),
            Event("a", "add_to_cart", -70), Event("a", "purchase", -45),
            Event("b", "view_item", -50), Event("b", "add_to_cart", -50), Event("b", "purchase", -40),
            Event("c", "view_item", -140), Event("c", "add_to_cart", -80), Event("c", "purchase", -50),
        ];
        using var client = AuthorizedClient();
        var data = await client.GetFromJsonAsync<JsonElement>("/v1/behavior/funnel?hours=6&minutes=60&stages=view_item,add_to_cart,purchase");
        Assert.Equal([3, 2, 1], data.GetProperty("stages").EnumerateArray().Select(row => row.GetProperty("sessions").GetInt32()));

        JourneyEvent Event(string session, string name, int minutes) => new(session, "visitor", name, null, now.AddMinutes(minutes));
    }

    [Fact]
    public async Task Replay_redacts_session_identifiers_ignores_unknown_events_and_keeps_sequence()
    {
        var now = DateTimeOffset.UtcNow;
        factory.Journey.Events =
        [
            new("session-secret-a", "visitor-secret", "$pageview", "https://example.test/products/123?name=private-value", now.AddMinutes(-11)),
            new("session-secret-a", "visitor-secret", "name_that_should_not_appear", "https://example.test/products/123", now.AddMinutes(-10)),
            new("session-secret-a", "visitor-secret", "booking_payment_start", "https://example.test/booking", now.AddMinutes(-9)),
        ];
        using var client = AuthorizedClient();
        var data = await client.GetFromJsonAsync<JsonElement>("/v1/behavior/sessions?hours=1");

        var session = Assert.Single(data.GetProperty("sessions").EnumerateArray());
        var steps = session.GetProperty("steps");
        Assert.Equal(2, steps.GetArrayLength());
        Assert.Equal("/products/:id", steps[0].GetProperty("page").GetString());
        Assert.Equal("booking_payment_started", steps[1].GetProperty("name").GetString());
        Assert.DoesNotContain("secret", data.GetRawText(), StringComparison.Ordinal);
        Assert.DoesNotContain("private-value", data.GetRawText(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task Heatmap_normalizes_coordinates_and_deduplicates_scroll_milestones()
    {
        var now = DateTimeOffset.UtcNow;
        factory.Journey.Events =
        [
            Event("a", "$click", new(200, 500, 400, 1000, 400, null)),
            Event("a", "$click", new(400, 1000, 400, 1000, 400, null)),
            Event("a", "$click", new(401, 1000, 400, 1000, 400, null)),
            Event("a", "$scroll", new(null, null, null, null, 400, 25)),
            Event("a", "$scroll", new(null, null, null, null, 400, 75)),
            Event("b", "$scroll", new(null, null, null, null, null, 50)),
            Event("c", "$click", new(50, 50, 1200, 1200, 1200, null)),
        ];
        using var client = AuthorizedClient();
        var index = await client.GetFromJsonAsync<JsonElement>("/v1/behavior/heatmap?hours=1");
        Assert.Equal("/cart", index.GetProperty("pages")[0].GetProperty("page").GetString());
        var map = await client.GetFromJsonAsync<JsonElement>("/v1/behavior/heatmap?hours=1&page=%2Fcart&device=narrow");
        Assert.Equal(3, map.GetProperty("clicks").GetInt32());
        Assert.Equal(2, map.GetProperty("plottedClicks").GetInt32());
        Assert.Equal(9, map.GetProperty("cells")[1].GetProperty("column").GetInt32());
        Assert.Equal([1, 1, 1, 0], map.GetProperty("scroll").EnumerateArray().Select(row => row.GetProperty("sessions").GetInt32()));

        JourneyEvent Event(string session, string name, InteractionGeometry geometry) =>
            new(session, "visitor", name, "https://example.test/cart", now.AddMinutes(-4), Geometry: geometry);
    }

    [Fact]
    public async Task Project_metadata_verifies_the_write_key_without_returning_either_key()
    {
        using var client = AuthorizedClient();
        client.DefaultRequestHeaders.Add("X-Tarantula-Write-Key", "tk_dev_local_only");
        var data = await client.GetFromJsonAsync<JsonElement>("/v1/project");
        Assert.Equal("demo", data.GetProperty("id").GetString());
        Assert.True(data.GetProperty("writeKeyMatches").GetBoolean());
        Assert.DoesNotContain("dev_local_only", data.GetRawText(), StringComparison.Ordinal);
    }

    private HttpClient AuthorizedClient()
    {
        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Add("X-Tarantula-Read-Key", "rk_dev_local_only_secret");
        return client;
    }
}
