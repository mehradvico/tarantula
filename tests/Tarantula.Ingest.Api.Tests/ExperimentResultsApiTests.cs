using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Tarantula.Application.Abstractions;

namespace Tarantula.Ingest.Api.Tests;

public sealed class ExperimentResultsApiTests(CollectApiTests.Factory factory) : IClassFixture<CollectApiTests.Factory>
{
    [Fact]
    public async Task Counts_unique_exposures_and_goals_within_a_complete_window()
    {
        var now = DateTimeOffset.UtcNow;
        factory.Journey.Events =
        [
            Row("z-1", "converted", -80, "control"), Row("a-2", "converted", -60),
            Row("c-3", "converted", -66, "control"), Row("d-4", "converted", -1),
            Row("e-1", "before-exposure", -100), Row("e-2", "before-exposure", -80, "alternative"),
            Row("f-1", "pending", -20, "alternative"), Row("f-2", "pending", -10),
            Row("g-1", "two-variants", -95, "alternative"), Row("g-2", "two-variants", -90, "control"),
            Row("h-1", "outside-window", -140, "control"), Row("h-2", "outside-window", -30),
        ];
        using var client = factory.CreateClient();
        var publishedAt = Uri.EscapeDataString(now.AddHours(-4).ToString("O"));
        var url = $"/v1/growth/experiments/results?key=checkout&version=6&goal=purchase&variants=control,alternative&publishedAt={publishedAt}&windowHours=1";
        using var denied = await client.GetAsync(url);
        Assert.Equal(HttpStatusCode.Unauthorized, denied.StatusCode);
        client.DefaultRequestHeaders.Add("X-Tarantula-Read-Key", "rk_dev_local_only_secret");
        var body = await client.GetFromJsonAsync<JsonElement>(url);
        var variants = body.GetProperty("variants");
        Assert.Equal(1, body.GetProperty("conflicts").GetInt32());
        Assert.Equal(new[] { 2, 2 }, Counts("exposed"));
        Assert.Equal(new[] { 2, 1 }, Counts("eligible"));
        Assert.Equal(new[] { 1, 0 }, Counts("conversions"));

        JourneyEvent Row(string session, string browser, int minute, string? variant = null) =>
            new(session, browser, variant is null ? "purchase" : "experiment_exposure", null, now.AddMinutes(minute), ExperimentVariant: variant);
        int[] Counts(string field) => variants.EnumerateArray().Select(row => row.GetProperty(field).GetInt32()).ToArray();
    }
}
