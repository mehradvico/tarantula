using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Tarantula.Application.Common;
using Tarantula.Application.Reporting;
using Tarantula.Infrastructure.Pastil;
using Tarantula.Infrastructure.Reporting;
namespace Tarantula.Infrastructure.Tests;
public sealed class SqlDeadlineTests
{
    [Fact]
    public async Task Total_query_budget_cancels_slow_open_and_returns_unavailable_instead_of_empty_success()
    {
        var options=Options.Create(new SqlBiOptions{AllowedSources=[new(){Project="fixture",Server="approved",Database="metrics",Schemas=["analytics"],Objects=["analytics.Orders"]}]});
        async Task<SqlConnection> Slow(string text,CancellationToken ct){await Task.Delay(Timeout.InfiniteTimeSpan,ct);throw new InvalidOperationException();}
        var reader=new ReadOnlySqlReader(options,Options.Create(new PastilOptions()),NullLogger<ReadOnlySqlReader>.Instance,Slow,TimeSpan.FromMilliseconds(5));
        var result=await reader.QueryAsync("fixture",new(new("Server=approved;Database=metrics;User ID=reader;Password=fixture",["analytics"]),"SELECT 1",[],10),default);
        Assert.False(result.IsSuccess);Assert.Equal(ErrorKind.Unavailable,result.Error!.Kind);Assert.Null(result.Value);
    }
}
