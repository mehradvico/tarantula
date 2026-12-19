using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Tarantula.Application.Abstractions;
using Tarantula.Application.Reporting;
namespace Tarantula.Ingest.Api.Tests;
public sealed class BiApiTests:IClassFixture<BiApiTests.Factory>
{
    public sealed class Factory:WebApplicationFactory<Program>
    {
        public Reader Data {get;}=new();
        protected override void ConfigureWebHost(Microsoft.AspNetCore.Hosting.IWebHostBuilder builder)=>builder.ConfigureServices(services=>{
            foreach(var item in services.Where(item=>item.ServiceType==typeof(IHostedService)&&item.ImplementationType?.Name=="ClickHouseSchemaInitializer").ToList())services.Remove(item);
            services.AddSingleton<IProjectRegistry>(new Registry());services.AddSingleton<IBiReportReader>(Data);
        });
    }
    private sealed class Registry:IProjectRegistry
    {
        public Task<ProjectInfo?> FindByWriteKeyAsync(string key,CancellationToken ct)=>Task.FromResult<ProjectInfo?>(null);
        public Task<ProjectInfo?> FindByReadKeyAsync(string key,CancellationToken ct)=>Task.FromResult<ProjectInfo?>(key is "pastil" or "demo"?new(key,key,[]):null);
    }
    public sealed class Reader:IBiReportReader
    {
        public bool Available=true,Hold;public int Entered;
        public TaskCompletionSource Gate=new(TaskCreationOptions.RunContinuationsAsynchronously);
        public async Task<BiReportData> ReadAsync(string project,BiQuerySpec spec,DateTimeOffset at,CancellationToken ct){
            if(Hold){Interlocked.Increment(ref Entered);await Gate.Task.WaitAsync(ct);}
            return new(Available,[new BiRow(spec.Dimensions!.ToDictionary(key=>key,_=>"2026-11-20"),spec.Measures!.ToDictionary(key=>key,_=>2L))],false);
        }
    }
    private readonly Factory _factory;private readonly HttpClient _client;
    public BiApiTests(Factory factory){_factory=factory;_client=factory.CreateClient();}
    private static BiQuerySpec Query()=>new("events",7,["day"],["events"],[],"events");
    private Task<HttpResponseMessage> Post(BiQuerySpec? body,string? key="pastil"){
        var request=new HttpRequestMessage(HttpMethod.Post,"/v1/reports/query"){Content=JsonContent.Create(body)};
        if(key is not null)request.Headers.Add("X-Tarantula-Read-Key",key);return _client.SendAsync(request);
    }
    [Theory]
    [InlineData(null)]
    [InlineData("tk_dev_local_only")]
    public async Task Query_requires_a_read_key(string? key)=>Assert.Equal(HttpStatusCode.Unauthorized,(await Post(Query(),key)).StatusCode);
    [Fact]
    public async Task Null_invalid_and_foreign_business_queries_do_not_return_data(){
        Assert.Equal(HttpStatusCode.BadRequest,(await Post(null)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest,(await Post(Query() with{Dimensions=["user_id"]})).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden,(await Post(new("product_sales",7,["product"],["orders"],[],"orders"),"demo")).StatusCode);
    }
    [Fact]
    public async Task Catalog_and_query_return_only_approved_report_data(){
        using var request=new HttpRequestMessage(HttpMethod.Get,"/v1/reports/catalog");request.Headers.Add("X-Tarantula-Read-Key","demo");
        var catalog=await(await _client.SendAsync(request)).Content.ReadFromJsonAsync<BiCatalog>();Assert.Single(catalog!.Datasets);
        var response=await Post(Query());Assert.Equal(HttpStatusCode.OK,response.StatusCode);
        var report=await response.Content.ReadFromJsonAsync<BiReport>();Assert.Equal(2,Assert.Single(report!.Rows).Measures["events"]);
        Assert.Equal("no-store",response.Headers.CacheControl!.ToString());
    }
    [Fact]
    public async Task Disconnected_source_returns_503_instead_of_a_zero_report(){
        _factory.Data.Available=false;
        try{Assert.Equal(HttpStatusCode.ServiceUnavailable,(await Post(Query())).StatusCode);}finally{_factory.Data.Available=true;}
    }
    [Fact]
    public async Task Only_two_expensive_queries_can_run_at_once(){
        _factory.Data.Entered=0;_factory.Data.Hold=true;_factory.Data.Gate=new(TaskCreationOptions.RunContinuationsAsynchronously);
        var first=Post(Query());var second=Post(Query());
        try{
            using var deadline=new CancellationTokenSource(TimeSpan.FromSeconds(10));
            while(Volatile.Read(ref _factory.Data.Entered)<2)await Task.Delay(10,deadline.Token);
            Assert.Equal(HttpStatusCode.TooManyRequests,(await Post(Query())).StatusCode);
        }finally{_factory.Data.Hold=false;_factory.Data.Gate.TrySetResult();await Task.WhenAll(first,second);}
    }
}
