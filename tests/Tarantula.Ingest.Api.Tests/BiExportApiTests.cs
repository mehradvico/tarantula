using System.Net;
using System.Net.Http.Json;
using System.Text;
using Tarantula.Application.Reporting;

namespace Tarantula.Ingest.Api.Tests;

public sealed class BiExportApiTests(BiApiTests.Factory factory) : IClassFixture<BiApiTests.Factory>
{
    private readonly HttpClient client = factory.CreateClient();
    private static BiQuerySpec Query() => new("events", 7, ["day"], ["events"], [], "events");
    private Task<HttpResponseMessage> Post(object body, string? key = "demo")
    {
        var request = new HttpRequestMessage(HttpMethod.Post, "/v1/reports/export") { Content = JsonContent.Create(body) };
        if (key is not null) request.Headers.Add("X-Tarantula-Read-Key", key);
        return client.SendAsync(request);
    }

    [Fact]
    public async Task Unauthorized_malformed_json_is_rejected_before_body_parsing()
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, "/v1/reports/export") { Content = new StringContent("not-json", Encoding.UTF8, "application/json") };
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.SendAsync(request)).StatusCode);
    }

    [Fact]
    public async Task Authenticated_non_json_requests_return_a_controlled_bad_request()
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, "/v1/reports/export") { Content = new StringContent("plain text", Encoding.UTF8, "text/plain") };
        request.Headers.Add("X-Tarantula-Read-Key", "demo");
        Assert.Equal(HttpStatusCode.BadRequest, (await client.SendAsync(request)).StatusCode);
    }

    [Theory]
    [InlineData("csv", "text/csv")]
    [InlineData("xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")]
    public async Task Downloads_are_private_attachments_with_explicit_truncation_metadata(string format, string contentType)
    {
        var response = await Post(new { query = Query(), format, language = "en" });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(contentType, response.Content.Headers.ContentType!.MediaType);
        Assert.Equal("attachment", response.Content.Headers.ContentDisposition!.DispositionType);
        Assert.Equal("no-store", response.Headers.CacheControl!.ToString());
        Assert.Equal("false", response.Headers.GetValues("X-Tarantula-Truncated").Single());
        Assert.Equal("nosniff", response.Headers.GetValues("X-Content-Type-Options").Single());
        Assert.NotEmpty(await response.Content.ReadAsByteArrayAsync());
    }

    [Fact]
    public async Task Invalid_format_foreign_business_scope_and_source_failure_remain_errors()
    {
        Assert.Equal(HttpStatusCode.BadRequest, (await Post(new { query = Query(), format = "pdf" })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await Post(new { query = new BiQuerySpec("product_sales", 7, ["product"], ["orders"], [], "orders"), format = "xlsx" })).StatusCode);
        factory.Data.Available = false;
        try { Assert.Equal(HttpStatusCode.ServiceUnavailable, (await Post(new { query = Query(), format = "csv" })).StatusCode); }
        finally { factory.Data.Available = true; }
    }
}
