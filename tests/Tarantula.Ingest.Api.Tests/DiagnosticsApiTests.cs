using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Tarantula.Application.Abstractions;
using Tarantula.Application.Diagnostics;
namespace Tarantula.Ingest.Api.Tests;
public sealed class DiagnosticsApiTests:IClassFixture<DiagnosticsApiTests.Factory>
{
    public sealed class Factory:WebApplicationFactory<Program>
    {
        public Reader Data {get;}=new();
        protected override void ConfigureWebHost(Microsoft.AspNetCore.Hosting.IWebHostBuilder builder)=>builder.ConfigureServices(services=>{
            foreach(var item in services.Where(item=>item.ServiceType==typeof(IHostedService)&&item.ImplementationType?.Name=="ClickHouseSchemaInitializer").ToList())services.Remove(item);
            services.AddSingleton<IProjectRegistry>(new Registry());services.AddSingleton<IDiagnosticsReader>(Data);
        });
    }
    private sealed class Registry:IProjectRegistry
    {
        public Task<ProjectInfo?> FindByWriteKeyAsync(string key,CancellationToken ct)=>Task.FromResult<ProjectInfo?>(null);
        public Task<ProjectInfo?> FindByReadKeyAsync(string key,CancellationToken ct)=>Task.FromResult<ProjectInfo?>(key=="read"?new("project-a","A",[]):null);
    }
    public sealed class Reader:IDiagnosticsReader
    {
        public bool Available=true,Hold;public int Entered;public string? Project;
        public TaskCompletionSource Gate=new(TaskCreationOptions.RunContinuationsAsynchronously);
        public async Task<DiagnosticsData> ReadAsync(string project,DiagnosticSpec spec,DateTimeOffset at,CancellationToken ct){Project=project;if(Hold){Interlocked.Increment(ref Entered);await Gate.Task.WaitAsync(ct);}return new(Available,2,1,[],[],false);}
    }
    private readonly Factory _factory;private readonly HttpClient _client;
    public DiagnosticsApiTests(Factory factory){_factory=factory;_client=factory.CreateClient();}
    private Task<HttpResponseMessage> Get(string query="kind=errors&days=7",string? key="read")
    {var request=new HttpRequestMessage(HttpMethod.Get,"/v1/diagnostics?"+query);if(key is not null)request.Headers.Add("X-Tarantula-Read-Key",key);return _client.SendAsync(request);}
    [Fact]
    public async Task Missing_or_write_keys_are_unauthorized_even_with_invalid_query(){Assert.Equal(HttpStatusCode.Unauthorized,(await Get("days=bad",null)).StatusCode);Assert.Equal(HttpStatusCode.Unauthorized,(await Get("days=bad","write")).StatusCode);}
    [Fact]
    public async Task Unknown_kind_days_and_release_are_rejected(){foreach(var query in new[]{"kind=raw","days=bad","days=365","version=bad%20version"})Assert.Equal(HttpStatusCode.BadRequest,(await Get(query)).StatusCode);}
    [Fact]
    public async Task Valid_reports_are_private_project_scoped_and_do_not_expose_raw_event_properties()
    {
        using var response=await Get("kind=performance&days=30&project=other");Assert.Equal(HttpStatusCode.OK,response.StatusCode);Assert.Equal("no-store",response.Headers.CacheControl!.ToString());Assert.Equal("project-a",_factory.Data.Project);var report=await response.Content.ReadFromJsonAsync<DiagnosticsReport>();Assert.Equal(2,report!.Events);Assert.DoesNotContain("properties",await response.Content.ReadAsStringAsync());
    }
    [Fact]
    public async Task Source_failure_returns503(){_factory.Data.Available=false;try{Assert.Equal(HttpStatusCode.ServiceUnavailable,(await Get()).StatusCode);}finally{_factory.Data.Available=true;}}
    [Fact]
    public async Task Diagnostics_share_the_bounded_expensive_query_limiter()
    {
        _factory.Data.Entered=0;_factory.Data.Hold=true;_factory.Data.Gate=new(TaskCreationOptions.RunContinuationsAsynchronously);var first=Get();var second=Get();
        try{using var deadline=new CancellationTokenSource(TimeSpan.FromSeconds(10));while(Volatile.Read(ref _factory.Data.Entered)<2)await Task.Delay(10,deadline.Token);Assert.Equal(HttpStatusCode.TooManyRequests,(await Get()).StatusCode);}
        finally{_factory.Data.Hold=false;_factory.Data.Gate.TrySetResult();await Task.WhenAll(first,second);}
    }
}
