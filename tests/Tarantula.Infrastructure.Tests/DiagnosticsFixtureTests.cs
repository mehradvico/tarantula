using System.Net;
using System.Text.Json;
using ClickHouse.Client.ADO;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Tarantula.Application.Diagnostics;
using Tarantula.Domain.Events;
using Tarantula.Infrastructure.ClickHouse;
namespace Tarantula.Infrastructure.Tests;
public sealed class DiagnosticsFixtureTests
{
    [BiClickHouseFact]
    public async Task Real_reports_preserve_exact_impacts_release_filters_quantiles_and_historical_privacy()
    {
        var text=Environment.GetEnvironmentVariable("TARANTULA_TEST_CLICKHOUSE")!;var builder=new ClickHouseConnectionStringBuilder(text);Assert.Contains(builder.Host,new[]{"127.0.0.1","localhost"});Assert.Equal(18123,builder.Port);
        var options=Options.Create(new ClickHouseOptions{ConnectionString=text,Database=$"tk_diagnostics_{Guid.NewGuid():N}"});var http=new HttpFactory();using var connection=new ClickHouseConnection(text,http.CreateClient("fixture"));await connection.OpenAsync();
        var at=new DateTimeOffset(2026,11,22,0,0,0,TimeSpan.Zero);var time=at.AddHours(-1);
        TrackedEvent E(string name,string visitor,string json)=>new(){Id=Guid.NewGuid(),ProjectId="fixture",Name=Name(name),AnonymousId=visitor,SessionId="shared",OccurredAt=time,ReceivedAt=time,Consent=ConsentLevel.Analytics,PropertiesJson=json};
        const string error="""{"error_type":"TypeError","script_path":"/_nuxt/app.js","line":4,"column":5,"app_version":"2.0"}""";
        string Perf(object value,string version="2.0",string metric="ttfb")=>JsonSerializer.Serialize(new{metric,value,app_version=version});
        try{
            foreach(var sql in ClickHouseSchema.Statements(options.Value)){using var cmd=connection.CreateCommand();cmd.CommandText=sql;await cmd.ExecuteNonQueryAsync();}
            await new ClickHouseEventStore(http,options).AppendAsync([
                E("$error","a",error),E("$error","b",error),E("$error","a",error.Replace("2.0","1.0")),
                E("$error","private","""{"error_type":"Error","script_path":"/users/alice@example.test/app.js?SECRET","line":0,"column":0,"app_version":"user@example.test","message":"SECRET"}"""),
                E("$error","bad","""{"error_type":"private:SECRET","line":1,"column":1}"""),
                E("$error","foreign",error) with{ProjectId="other"},E("$error","future",error) with{ReceivedAt=at.AddSeconds(1)},
                E("$performance","a",Perf(100)),E("$performance","b",Perf(200)),E("$performance","a",Perf(300)),E("$performance","a",Perf(0.1,metric:"cls")),E("$performance","a",Perf(900,"1.0")),
                E("$performance","bad",Perf("500")),E("$performance","bad",Perf(-1)),E("$performance","bad",Perf(101,metric:"cls")),E("$performance","anon",Perf(25)) with{Consent=ConsentLevel.Anonymous}
            ],default);
            var reader=new ClickHouseDiagnosticsReader(http,options,NullLogger<ClickHouseDiagnosticsReader>.Instance);
            var errors=await reader.ReadAsync("fixture",new("errors",7,"2.0"),at,default);if(!errors.Available){using var debug=connection.CreateCommand();debug.CommandText=ClickHouseDiagnosticsReader.Query(new("errors",7,"2.0"),ClickHouseSchema.EventsTable(options.Value));foreach(var item in new Dictionary<string,object>{{"project","fixture"},{"start",at.AddDays(-7).UtcDateTime.ToString("yyyy-MM-dd HH:mm:ss.fff",System.Globalization.CultureInfo.InvariantCulture)},{"end",at.UtcDateTime.ToString("yyyy-MM-dd HH:mm:ss.fff",System.Globalization.CultureInfo.InvariantCulture)},{"version","2.0"}}){var parameter=debug.CreateParameter();parameter.ParameterName=item.Key;parameter.Value=item.Value;debug.Parameters.Add(parameter);}using var failed=await debug.ExecuteReaderAsync();}Assert.True(errors.Available);Assert.Equal(2,errors.Events);Assert.Equal(2,errors.Users);var group=Assert.Single(errors.Errors);Assert.Equal(2,group.Events);Assert.Equal("/_nuxt/app.js",group.Script);Assert.Equal(4,group.Line);Assert.Equal(time,group.FirstSeen);Assert.Empty(errors.Metrics);
            var unknown=await reader.ReadAsync("fixture",new("errors",7,"unknown"),at,default);Assert.Equal(1,unknown.Events);Assert.Equal("unknown",Assert.Single(unknown.Errors).Script);Assert.DoesNotContain("SECRET",JsonSerializer.Serialize(unknown));Assert.DoesNotContain("example.test",JsonSerializer.Serialize(unknown));
            var perf=await reader.ReadAsync("fixture",new("performance",7,"2.0"),at,default);Assert.True(perf.Available);Assert.Equal(4,perf.Events);Assert.Equal(2,perf.Users);var timing=Assert.Single(perf.Metrics,row=>row.Metric=="ttfb");Assert.Equal(3,timing.Samples);Assert.Equal(200,timing.P50);Assert.Equal(300,timing.P95);Assert.Equal(100,timing.Minimum);Assert.Equal("score",Assert.Single(perf.Metrics,row=>row.Metric=="cls").Unit);
            var empty=await reader.ReadAsync("fixture",new("performance",7,"missing"),at,default);Assert.True(empty.Available);Assert.Equal(0,empty.Events);Assert.Empty(empty.Metrics);


            var longPath="/"+new string('a',185)+".js";
            await new ClickHouseEventStore(http,options).AppendAsync([E("$error","long",JsonSerializer.Serialize(new{error_type="TypeError",script_path=longPath,line=0,column=0,app_version="history-long"})),E("$error","slash","""{"error_type":"TypeError","script_path":"//host/app.js","line":0,"column":0,"app_version":"history-long"}""")],default);
            var legacy=await reader.ReadAsync("fixture",new("errors",7,"history-long"),at,default);Assert.True(legacy.Available);Assert.Equal(2,legacy.Events);Assert.Equal("unknown",Assert.Single(legacy.Errors).Script);

            var cappedErrors=Enumerable.Range(0,101).Select(i=>E("$error","cap",JsonSerializer.Serialize(new{error_type="Error",script_path=$"/chunk{i}.js",line=1,column=0,app_version="cap"})));
            var cappedMetrics=Enumerable.Range(0,1001).Select(i=>E("$performance","cap",Perf(i,"cap"+i)));
            await new ClickHouseEventStore(http,options).AppendAsync(cappedErrors.Concat(cappedMetrics).ToArray(),default);
            var errorsLimit=await reader.ReadAsync("fixture",new("errors",7,"cap"),at,default);Assert.True(errorsLimit.Available);Assert.True(errorsLimit.Truncated);Assert.Equal(100,errorsLimit.Errors.Count);Assert.Equal(101,errorsLimit.Events);Assert.Equal(1,errorsLimit.Users);
            var metricsLimit=await reader.ReadAsync("fixture",new("performance",7,null),at,default);Assert.True(metricsLimit.Available);Assert.True(metricsLimit.Truncated);Assert.Equal(1000,metricsLimit.Metrics.Count);Assert.Equal(1006,metricsLimit.Events);Assert.Equal(3,metricsLimit.Users);

            var missing=new ClickHouseDiagnosticsReader(http,Options.Create(new ClickHouseOptions{ConnectionString=text,Database="tk_missing_"+Guid.NewGuid().ToString("N")}),NullLogger<ClickHouseDiagnosticsReader>.Instance);Assert.False((await missing.ReadAsync("fixture",new("errors",7,null),at,default)).Available);
        }finally{using var cleanup=connection.CreateCommand();cleanup.CommandText=$"DROP DATABASE IF EXISTS {options.Value.Database}";await cleanup.ExecuteNonQueryAsync();}
    }
    private static EventName Name(string value){Assert.True(EventName.TryCreate(value,out var name));return name;}
    private sealed class HttpFactory:IHttpClientFactory{public HttpClient CreateClient(string name)=>new(new HttpClientHandler{AutomaticDecompression=DecompressionMethods.All});}
}
