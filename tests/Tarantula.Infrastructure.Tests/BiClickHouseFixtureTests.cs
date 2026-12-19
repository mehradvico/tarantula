using System.Net;
using ClickHouse.Client.ADO;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Tarantula.Application.Reporting;
using Tarantula.Domain.Events;
using Tarantula.Infrastructure.ClickHouse;
using Tarantula.Infrastructure.Pastil;
using Tarantula.Infrastructure.Reporting;
namespace Tarantula.Infrastructure.Tests;
public sealed class BiClickHouseFixtureTests
{
    [BiClickHouseFact]
    public async Task Raw_aggregation_preserves_identity_Tehran_days_filters_and_true_totals()
    {
        var text=Environment.GetEnvironmentVariable("TARANTULA_TEST_CLICKHOUSE")!;var builder=new ClickHouseConnectionStringBuilder(text);
        Assert.Contains(builder.Host,new[]{"127.0.0.1","localhost"});Assert.Equal(18123,builder.Port);
        var options=Options.Create(new ClickHouseOptions{ConnectionString=text,Database=$"tk_bi_{Guid.NewGuid():N}"});var http=new HttpFactory();
        using var connection=new ClickHouseConnection(text,http.CreateClient("fixture"));await connection.OpenAsync();
        var at=new DateTimeOffset(2026,11,21,23,0,0,TimeSpan.Zero);var before=new DateTimeOffset(2026,11,20,20,29,59,TimeSpan.Zero);
        try
        {
            foreach(var sql in ClickHouseSchema.Statements(options.Value)){using var cmd=connection.CreateCommand();cmd.CommandText=sql;await cmd.ExecuteNonQueryAsync();}
            await new ClickHouseEventStore(http,options).AppendAsync([
                E("$pageview","a","shared",before,"/"),E("$pageview","a","shared",before.AddSeconds(2),"/store"),
                E("$pageview","b","shared",before.AddSeconds(3),"/store"),E("$click","a","shared",before.AddSeconds(4),"/store"),
                E("$heartbeat","c","alone",before.AddSeconds(5),"/store"),E("$pageview","outside","other",before,"/") with {ProjectId="other"},
                E("$pageview","future","f",at.AddSeconds(1),"/")],default);
            var reader=new BiReportReader(http,options,Options.Create(new PastilOptions()),NullLogger<BiReportReader>.Instance);
            var spec=new BiQuerySpec("events",7,[],["events","users","sessions","page_views"],[],"events");
            var total=await reader.ReadAsync("fixture",spec,at,default);Assert.True(total.Available);
            var row=Assert.Single(total.Rows);Assert.Equal(4,row.Measures["events"]);Assert.Equal(2,row.Measures["users"]);Assert.Equal(2,row.Measures["sessions"]);Assert.Equal(3,row.Measures["page_views"]);
            var days=await reader.ReadAsync("fixture",spec with{Dimensions=["day"],SortBy="day",Descending=false},at,default);
            Assert.Equal(new[]{"2026-11-20","2026-11-21"},days.Rows.Select(r=>r.Dimensions["day"]));Assert.Equal(3,days.Rows.Sum(r=>r.Measures["users"]));
            var limited=await reader.ReadAsync("fixture",spec with{Dimensions=["event"],Measures=["events"],Limit=1},at,default);Assert.True(limited.Truncated);Assert.Equal("$pageview",Assert.Single(limited.Rows).Dimensions["event"]);
            var having=await reader.ReadAsync("fixture",spec with{Dimensions=["event"],Measures=["events"],Filters=[new("events","gte","2")]},at,default);Assert.Single(having.Rows);
            var filtered=await reader.ReadAsync("fixture",spec with{Filters=[new("page","contains","STORE")]},at,default);Assert.Equal(3,Assert.Single(filtered.Rows).Measures["events"]);
            var literal=await reader.ReadAsync("fixture",spec with{Filters=[new("page","contains","x' OR 1=1 --")]},at,default);Assert.Equal(0,Assert.Single(literal.Rows).Measures["events"]);
        }
        finally{using var cmd=connection.CreateCommand();cmd.CommandText=$"DROP DATABASE IF EXISTS {options.Value.Database}";await cmd.ExecuteNonQueryAsync();}
    }

    [BiClickHouseFact]
    public async Task Disconnect_cancels_server_work_instead_of_leaving_a_query_running()
    {
        var builder=new ClickHouseConnectionStringBuilder(Environment.GetEnvironmentVariable("TARANTULA_TEST_CLICKHOUSE")!);
        Assert.Contains(builder.Host,new[]{"127.0.0.1","localhost"});Assert.Equal(18123,builder.Port);
        using var http=new HttpClient{BaseAddress=new Uri("http://127.0.0.1:18123/")};
        http.DefaultRequestHeaders.Add("X-ClickHouse-User",builder.Username);http.DefaultRequestHeaders.Add("X-ClickHouse-Key",builder.Password);
        var id="tk_cancel_"+Guid.NewGuid().ToString("N");
        var plan=BiQuerySql.Build(new("events",7,[],["events"],[],"events"),"fixture",DateTimeOffset.UtcNow,"fixture.events");
        var settings=plan.Text[(plan.Text.IndexOf(" SETTINGS ",StringComparison.Ordinal)+10)..];
        using var cancel=new CancellationTokenSource();
        var running=http.PostAsync("?query_id="+id,new StringContent("SELECT sleepEachRow(0.02) FROM numbers(1000) SETTINGS max_block_size=10, "+settings),cancel.Token);
        async Task<bool> Active(){return (await http.GetStringAsync("?query="+Uri.EscapeDataString("SELECT count() FROM system.processes WHERE query_id='"+id+"'"))).Trim()=="1";}
        try
        {
            var observed=false;for(var i=0;i<40;i++){if(await Active()){observed=true;break;}await Task.Delay(50);}
            Assert.True(observed,"Fixture query must be running before cancellation.");cancel.Cancel();
            await Assert.ThrowsAnyAsync<OperationCanceledException>(async()=>{using var response=await running;});
            var active=true;for(var i=0;i<60;i++){active=await Active();if(!active)break;await Task.Delay(50);}
            Assert.False(active,"Disconnected BI query must stop server-side before a new limiter lease is admitted.");
        }
        finally
        {
            cancel.Cancel();using var cleanup=await http.PostAsync("",new StringContent("KILL QUERY WHERE query_id='"+id+"' SYNC"));
        }
    }

    private static TrackedEvent E(string value,string visitor,string session,DateTimeOffset at,string page)
    {Assert.True(EventName.TryCreate(value,out var name));return new(){Id=Guid.NewGuid(),ProjectId="fixture",Name=name,AnonymousId=visitor,SessionId=session,OccurredAt=at,ReceivedAt=at,Consent=ConsentLevel.Analytics,Url="https://app.pastil.pet"+page,PropertiesJson="{}"};}
    private sealed class HttpFactory:IHttpClientFactory{public HttpClient CreateClient(string name)=>new(new HttpClientHandler{AutomaticDecompression=DecompressionMethods.All});}
}
public sealed class BiClickHouseFactAttribute:FactAttribute
{public BiClickHouseFactAttribute(){if(string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("TARANTULA_TEST_CLICKHOUSE")))Skip="Requires isolated localhost:18123 ClickHouse fixture.";}}
