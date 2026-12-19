using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Tarantula.Application.Reporting;

namespace Tarantula.Ingest.Api.Tests;

public sealed class BiMetricApiTests(BiApiTests.Factory factory) : IClassFixture<BiApiTests.Factory>
{
    private readonly HttpClient client = factory.CreateClient();
    [Fact]
    public async Task Catalog_hides_other_project_models_and_metric_values_are_strings()
    {
        using var catalogRequest = new HttpRequestMessage(HttpMethod.Get, "/v1/reports/models");
        catalogRequest.Headers.Add("X-Tarantula-Read-Key", "demo");
        var catalogResponse = await client.SendAsync(catalogRequest);
        Assert.Equal(HttpStatusCode.OK, catalogResponse.StatusCode);
        var catalog = await catalogResponse.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Single(catalog.GetProperty("models").EnumerateArray());
        using var request = new HttpRequestMessage(HttpMethod.Post, "/v1/reports/metrics")
        { Content = JsonContent.Create(new BiMetricQuery("web_behavior", 1, 7, ["day"], ["events_per_session"], [])) };
        request.Headers.Add("X-Tarantula-Read-Key", "demo");
        var response = await client.SendAsync(request);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode); Assert.Equal("no-store", response.Headers.CacheControl!.ToString());
        var report = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("1", report.GetProperty("rows")[0].GetProperty("values").GetProperty("events_per_session").GetString());
    }

    [Fact]
    public async Task Auth_is_checked_before_json_parsing_and_plain_text_is_a_controlled_error()
    {
        using var anonymous = new HttpRequestMessage(HttpMethod.Post, "/v1/reports/metrics") { Content = new StringContent("not json", Encoding.UTF8, "application/json") };
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.SendAsync(anonymous)).StatusCode);
        using var text = new HttpRequestMessage(HttpMethod.Post, "/v1/reports/metrics") { Content = new StringContent("plain", Encoding.UTF8, "text/plain") };
        text.Headers.Add("X-Tarantula-Read-Key", "demo");
        Assert.Equal(HttpStatusCode.BadRequest, (await client.SendAsync(text)).StatusCode);
    }
}
