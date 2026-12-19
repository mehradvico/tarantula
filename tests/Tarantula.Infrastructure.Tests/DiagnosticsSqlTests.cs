using Tarantula.Application.Diagnostics;
using Tarantula.Infrastructure.ClickHouse;
namespace Tarantula.Infrastructure.Tests;
public sealed class DiagnosticsSqlTests
{
    [Theory]
    [InlineData("errors")]
    [InlineData("performance")]
    public void Query_has_one_snapshot_bound_values_and_resource_limits(string kind)
    {
        var sql=ClickHouseDiagnosticsReader.Query(new(kind,7,"unique_version"),"fixture.events");
        Assert.Contains("GROUPING SETS",sql);Assert.Contains("{project:String}",sql);Assert.Contains("{start:String}",sql);Assert.Contains("{end:String}",sql);Assert.Contains("{version:String}",sql);Assert.DoesNotContain("unique_version",sql);Assert.DoesNotContain("user_id",sql);Assert.Contains("max_memory_usage=134217728",sql);Assert.Contains("cancel_http_readonly_queries_on_client_close=1",sql);
    }
    [Fact]
    public void Invalid_identifiers_and_query_contracts_cannot_become_SQL()
    {
        Assert.Throws<ArgumentException>(()=>ClickHouseDiagnosticsReader.Query(new("errors",7,null),"fixture.events;DROP"));
        Assert.Throws<ArgumentException>(()=>ClickHouseDiagnosticsReader.Query(new("raw",7,null),"fixture.events"));
        Assert.Throws<ArgumentException>(()=>ClickHouseDiagnosticsReader.Query(new("errors",7,"'OR1=1"),"fixture.events"));
    }
}
