using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Tarantula.Application.Abstractions;
using Tarantula.Application.Common;
using Tarantula.Application.Reporting;
namespace Tarantula.Ingest.Api.Tests;
public sealed class SqlExplorerApiTests:IClassFixture<SqlExplorerApiTests.Factory>
{
    public sealed class Factory:WebApplicationFactory<Program>
    {
        public Reader Data {get;}=new();
        protected override void ConfigureWebHost(Microsoft.AspNetCore.Hosting.IWebHostBuilder builder)=>builder.ConfigureServices(services=>{
            foreach(var item in services.Where(item=>item.ServiceType==typeof(IHostedService)&&item.ImplementationType?.Name=="ClickHouseSchemaInitializer").ToList())services.Remove(item);
            services.AddSingleton<IProjectRegistry>(new Registry());services.AddSingleton<IReadOnlySqlReader>(Data);
        });
    }
    private sealed class Registry:IProjectRegistry
    {
        public Task<ProjectInfo?> FindByWriteKeyAsync(string key,CancellationToken ct)=>Task.FromResult<ProjectInfo?>(null);
        public Task<ProjectInfo?> FindByReadKeyAsync(string key,CancellationToken ct)=>Task.FromResult<ProjectInfo?>(key=="read"?new("project-a","A",[]):null);
    }
    public sealed class Reader:IReadOnlySqlReader
    {
        public string? Project;public bool Available=true;
        public Task<Result<SqlSourceSchema>> ProbeAsync(string project,SqlSourceSpec? spec,CancellationToken ct){Project=project;return Task.FromResult(Result<SqlSourceSchema>.Success(new([],false)));}
        public Task<Result<SqlGrid>> QueryAsync(string project,SqlQuerySpec spec,CancellationToken ct){Project=project;return Task.FromResult(Available?Result<SqlGrid>.Success(new([new("amount","number")],[["9007199254740993.1234567890"]],false,false)):Result<SqlGrid>.Failure(ErrorKind.Unavailable,"sql_source_unavailable","Unavailable."));}
    }
    private readonly Factory factory;private readonly HttpClient client;
    public SqlExplorerApiTests(Factory factory){this.factory=factory;client=factory.CreateClient();}
    private Task<HttpResponseMessage> Post(string path,string json,string? key="read")
    {var request=new HttpRequestMessage(HttpMethod.Post,path){Content=new StringContent(json,System.Text.Encoding.UTF8,"application/json")};if(key is not null)request.Headers.Add("X-Tarantula-Read-Key",key);return client.SendAsync(request);}
    [Fact]
    public async Task Missing_and_write_keys_are_rejected_before_json_parsing()
    {foreach(var key in new string?[]{null,"write"})Assert.Equal(HttpStatusCode.Unauthorized,(await Post("/v1/bi/sql","not JSON",key)).StatusCode);}
    [Fact]
    public async Task Sql_and_schema_are_private_and_project_scoped_with_exact_numbers()
    {
        using var schema=await Post("/v1/bi/schema","{}");Assert.Equal(HttpStatusCode.OK,schema.StatusCode);
        using var response=await Post("/v1/bi/sql","{\"sql\":\"SELECT 1\",\"parameters\":[],\"project\":\"other\"}");Assert.Equal(HttpStatusCode.OK,response.StatusCode);Assert.Equal("no-store",response.Headers.CacheControl!.ToString());Assert.Equal("project-a",factory.Data.Project);Assert.Contains("9007199254740993.1234567890",await response.Content.ReadAsStringAsync());
    }
    [Fact]
    public async Task Malformed_queries_are400_and_source_failure_is503()
    {
        Assert.Equal(HttpStatusCode.BadRequest,(await Post("/v1/bi/sql","not JSON")).StatusCode);Assert.Equal(HttpStatusCode.BadRequest,(await Post("/v1/bi/sql","{\"sql\":\"SELECT 1\",\"limit\":1001}")).StatusCode);
        factory.Data.Available=false;try{Assert.Equal(HttpStatusCode.ServiceUnavailable,(await Post("/v1/bi/sql","{\"sql\":\"SELECT 1\"}")).StatusCode);}finally{factory.Data.Available=true;}
    }
}
