using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Tarantula.Application.Abstractions;

namespace Tarantula.Ingest.Api.Tests;

public sealed class CampaignLinkApiTests : IClassFixture<CampaignLinkApiTests.Factory>
{
    public sealed class Factory : WebApplicationFactory<Program>
    {
        public Reader Source { get; } = new();
        protected override void ConfigureWebHost(Microsoft.AspNetCore.Hosting.IWebHostBuilder builder) => builder.ConfigureServices(services =>
        {
            foreach (var item in services.Where(x => x.ServiceType == typeof(IHostedService) && x.ImplementationType?.Name == "ClickHouseSchemaInitializer").ToList()) services.Remove(item);
            services.AddSingleton<IProjectRegistry>(new Registry());
            services.AddSingleton<ICampaignLinkReader>(Source);
        });
    }
    private sealed class Registry : IProjectRegistry
    {
        public Task<ProjectInfo?> FindByReadKeyAsync(string key, CancellationToken ct) => Task.FromResult<ProjectInfo?>(key switch
        { "read" => new("pastil", "P", []), "other" => new("other", "O", []), _ => null });
        public Task<ProjectInfo?> FindByWriteKeyAsync(string key, CancellationToken ct) => Task.FromResult<ProjectInfo?>(null);
    }
    public sealed class Reader : ICampaignLinkReader
    {
        public int Calls;
        public bool Fail;
        public Task<CampaignLinkData> ReadAsync(string projectId, DateTimeOffset start, DateTimeOffset end, CancellationToken ct)
        {
            Calls++;
            if (Fail) throw new InvalidOperationException("private adapter details");
            return Task.FromResult(new CampaignLinkData([new("winter-a", "instagram", "social", "winter", "banner-a", 17)], true));
        }
    }
    private readonly Factory factory;
    private readonly HttpClient client;
    public CampaignLinkApiTests(Factory value) { factory = value; client = value.CreateClient(); }
    private Task<HttpResponseMessage> Get(string? key, string query = "from=2026-11-01&to=2026-11-02")
    {
        var request = new HttpRequestMessage(HttpMethod.Get, "/v1/analytics/marketing/campaign-links?" + query);
        if (key is not null) request.Headers.Add("X-Tarantula-Read-Key", key);
        return client.SendAsync(request);
    }
    [Fact]
    public async Task Authorization_precedes_query_and_source_access()
    {
        var before = factory.Source.Calls;
        Assert.Equal(HttpStatusCode.Unauthorized, (await Get(null, "from=bad")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Get("write", "from=bad")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await Get("other", "from=bad")).StatusCode);
        Assert.Equal(before, factory.Source.Calls);
    }
    [Fact]
    public async Task Response_is_private_and_preserves_exact_tuple_counts_and_partial_flag()
    {
        using var response = await Get("read");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("no-store", response.Headers.CacheControl!.ToString());
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.True(body.GetProperty("truncated").GetBoolean());
        Assert.Equal("winter-a", body.GetProperty("links")[0].GetProperty("campaignId").GetString());
        Assert.Equal(17, body.GetProperty("links")[0].GetProperty("sessions").GetInt64());
    }
    [Fact]
    public async Task Unavailable_source_never_turns_into_zero_or_private_exception_text()
    {
        factory.Source.Fail = true;
        try
        {
            using var response = await Get("read");
            Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
            var text = await response.Content.ReadAsStringAsync();
            Assert.DoesNotContain("private adapter", text);
            Assert.DoesNotContain("links", text);
        }
        finally { factory.Source.Fail = false; }
    }
}
