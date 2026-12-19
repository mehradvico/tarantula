using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Tarantula.Application.Abstractions;
using Tarantula.Application.Business;
using Tarantula.Application.Common;

namespace Tarantula.Ingest.Api.Tests;

public sealed class BusinessHistoryApiTests : IClassFixture<BusinessHistoryApiTests.Factory>
{
    public sealed class Factory : WebApplicationFactory<Program>
    {
        public Reader Data { get; } = new();
        protected override void ConfigureWebHost(Microsoft.AspNetCore.Hosting.IWebHostBuilder builder) => builder.ConfigureServices(services =>
        {
            foreach (var item in services.Where(x => x.ServiceType == typeof(IHostedService) && x.ImplementationType?.Name == "ClickHouseSchemaInitializer").ToList()) services.Remove(item);
            services.AddSingleton<IProjectRegistry>(new Registry()); services.AddSingleton<IBusinessHistoryReader>(Data);
        });
    }
    private sealed class Registry : IProjectRegistry
    {
        public Task<ProjectInfo?> FindByReadKeyAsync(string key, CancellationToken ct) => Task.FromResult<ProjectInfo?>(key switch
        { "read" => new("pastil", "P", []), "other" => new("other", "O", []), _ => null });
        public Task<ProjectInfo?> FindByWriteKeyAsync(string key, CancellationToken ct) => Task.FromResult<ProjectInfo?>(null);
    }
    public sealed class Reader : IBusinessHistoryReader
    {
        public Result<BusinessHistoryData> Data = Result<BusinessHistoryData>.Success(new(12, 3, 1, 2, 4, null, null,
            [new("17", "pseudonym", null, null, "user", null, null, "recorded", null, null, "recorded")], null));
        public Task<Result<BusinessHistoryData>> GetAsync(string projectId, BusinessHistoryFilter filter, CancellationToken ct) => Task.FromResult(Data);
    }
    private readonly Factory factory;
    private readonly HttpClient client;
    public BusinessHistoryApiTests(Factory value) { factory = value; client = value.CreateClient(); }
    private Task<HttpResponseMessage> Get(string? key, string query = "dataset=users")
    {
        var request = new HttpRequestMessage(HttpMethod.Get, "/v1/business/history?" + query);
        if (key is not null) request.Headers.Add("X-Tarantula-Read-Key", key);
        return client.SendAsync(request);
    }
    [Fact]
    public async Task Read_key_and_project_gate_precede_invalid_query()
    {
        Assert.Equal(HttpStatusCode.Unauthorized, (await Get(null, "dataset=bad")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Get("write", "dataset=bad")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await Get("other", "dataset=bad")).StatusCode);
    }
    [Fact]
    public async Task All_history_response_is_private_and_preserves_nullable_fields_and_real_totals()
    {
        using var response = await Get("read");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("no-store", response.Headers.CacheControl!.ToString());
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(12, body.GetProperty("total").GetInt64());
        Assert.Equal(JsonValueKind.Null, body.GetProperty("query").GetProperty("from").ValueKind);
        Assert.Equal(JsonValueKind.Null, body.GetProperty("rows")[0].GetProperty("amount").ValueKind);
        Assert.Equal("17", body.GetProperty("rows")[0].GetProperty("id").GetString());
        Assert.Equal("IRT", body.GetProperty("currency").GetString());
    }
    [Fact]
    public async Task Failure_has_a_safe_code_and_no_fabricated_rows()
    {
        var previous = factory.Data.Data;
        factory.Data.Data = Result<BusinessHistoryData>.Failure(ErrorKind.Unavailable, "history_view_unavailable", "private detail");
        try
        {
            using var response = await Get("read");
            Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
            var body = await response.Content.ReadFromJsonAsync<JsonElement>();
            Assert.Equal("history_view_unavailable", body.GetProperty("error").GetString());
            Assert.False(body.TryGetProperty("message", out _)); Assert.False(body.TryGetProperty("rows", out _));
        }
        finally { factory.Data.Data = previous; }
    }
}
