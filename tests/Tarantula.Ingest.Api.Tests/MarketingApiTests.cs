using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Tarantula.Application.Abstractions;
using Tarantula.Application.Analytics;
namespace Tarantula.Ingest.Api.Tests;
public sealed class MarketingApiTests : IClassFixture<MarketingApiTests.Factory>
{
    public sealed class Factory : WebApplicationFactory<Program>
    {
        public Reader Data {get;} = new();
        protected override void ConfigureWebHost(Microsoft.AspNetCore.Hosting.IWebHostBuilder builder) => builder.ConfigureServices(services => {
            foreach(var item in services.Where(x=>x.ServiceType==typeof(IHostedService)&&x.ImplementationType?.Name=="ClickHouseSchemaInitializer").ToList()) services.Remove(item);
            services.AddSingleton<IProjectRegistry>(new Registry());services.AddSingleton<IMarketingAnalyticsReader>(Data);
        });
    }
    private sealed class Registry : IProjectRegistry
    {
        public Task<ProjectInfo?> FindByReadKeyAsync(string key,CancellationToken ct)=>Task.FromResult<ProjectInfo?>(key=="read"?new("tenant-a","A",[]):null);
        public Task<ProjectInfo?> FindByWriteKeyAsync(string key,CancellationToken ct)=>Task.FromResult<ProjectInfo?>(null);
    }
    public sealed class Reader : IMarketingAnalyticsReader
    {
        public bool Hold;public int Entered;public string? Project;
        public TaskCompletionSource Gate = new(TaskCreationOptions.RunContinuationsAsynchronously);
        public async Task<MarketingData> GetAsync(string id,DateTimeOffset start,DateTimeOffset end,CancellationToken ct)
        {Project=id;if(Hold){Interlocked.Increment(ref Entered);await Gate.Task.WaitAsync(ct);}return new([new("commerce",false,null,"view_unavailable")],[],[],[],true);}
    }
    private readonly Factory factory; private readonly HttpClient client;
    public MarketingApiTests(Factory value){factory=value;client=value.CreateClient();}
    private Task<HttpResponseMessage> Get(string? key="read",string dates="from=2026-11-01&to=2026-11-25")
    {var request=new HttpRequestMessage(HttpMethod.Get,"/v1/analytics/marketing?"+dates+"&project=other");if(key is not null)request.Headers.Add("X-Tarantula-Read-Key",key);return client.SendAsync(request);}
    [Fact] public async Task Missing_or_write_keys_cannot_read_even_with_invalid_dates()
    {Assert.Equal(HttpStatusCode.Unauthorized,(await Get(null, "from=bad")).StatusCode);Assert.Equal(HttpStatusCode.Unauthorized,(await Get("write","from=bad")).StatusCode);}
    [Fact] public async Task Date_range_is_required()
    {Assert.Equal(HttpStatusCode.BadRequest,(await Get("read", "from=bad")).StatusCode);}
    [Fact] public async Task Partial_source_failure_remains_explicit_in_private_scoped_response()
    {
        using var response=await Get();Assert.Equal(HttpStatusCode.OK,response.StatusCode);Assert.Equal("tenant-a",factory.Data.Project);
        Assert.Equal("no-store",response.Headers.CacheControl!.ToString());Assert.Equal("true",response.Headers.GetValues("X-Tarantula-Truncated").Single());
        var body=await response.Content.ReadFromJsonAsync<JsonElement>();Assert.False(body.GetProperty("sources")[0].GetProperty("available").GetBoolean());
        Assert.Equal("Asia/Tehran",body.GetProperty("timeZone").GetString());Assert.Empty(body.GetProperty("conversions").EnumerateArray());
    }
    [Fact] public async Task Third_concurrent_read_is_rejected_and_permits_are_released()
    {
        factory.Data.Hold=true;factory.Data.Entered=0;factory.Data.Gate=new(TaskCreationOptions.RunContinuationsAsynchronously);
        var first=Get();var second=Get();
        try { using var deadline=new CancellationTokenSource(TimeSpan.FromSeconds(10));while(Volatile.Read(ref factory.Data.Entered)<2)await Task.Delay(10,deadline.Token);
            Assert.Equal(HttpStatusCode.TooManyRequests,(await Get()).StatusCode); }
        finally {factory.Data.Hold=false;factory.Data.Gate.TrySetResult();await Task.WhenAll(first,second);}
        Assert.Equal(HttpStatusCode.OK,(await Get()).StatusCode);
    }
}
