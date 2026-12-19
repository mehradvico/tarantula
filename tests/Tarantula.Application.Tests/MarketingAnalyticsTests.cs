using Tarantula.Application.Abstractions;
using Tarantula.Application.Analytics;
using Tarantula.Application.Common;
namespace Tarantula.Application.Tests;
public sealed class MarketingAnalyticsTests
{
    private sealed class Registry : IProjectRegistry
    {
        public Task<ProjectInfo?> FindByReadKeyAsync(string key,CancellationToken ct) => Task.FromResult<ProjectInfo?>(key == "read" ? new("tenant-a","A",[]) : null);
        public Task<ProjectInfo?> FindByWriteKeyAsync(string key,CancellationToken ct) => Task.FromResult<ProjectInfo?>(null);
    }
    private sealed class Reader : IMarketingAnalyticsReader
    {
        public int Calls; public string? Project; public DateTimeOffset Start,End;
        public MarketingData Data = new([new("commerce",false,null,"view_unavailable"),new("sessions",true,null,null),new("events",true,null,null)],[],[],[],true);
        public Task<MarketingData> GetAsync(string id,DateTimeOffset from,DateTimeOffset to,CancellationToken ct)
        { Calls++;Project=id;Start=from;End=to;return Task.FromResult(Data); }
    }
    [Fact] public void Existing_session_fixtures_default_to_unknown_account_identity()
    {
        var session=new MarketingSession("session",null,DateTimeOffset.UnixEpoch,null,null,null,null,null,null,null,null);
        Assert.Null(session.UserKey);
        var activity=new MarketingEvent("event","session",DateTimeOffset.UnixEpoch,"purchase",null,null,null);
        Assert.Null(activity.Experiment);Assert.Null(activity.Variant);Assert.Null(activity.Revision);
    }
    [Theory]
    [InlineData("2026-02-30","2026-03-01")]
    [InlineData("2026-01-02","2026-01-01")]
    [InlineData("2025-01-01","2026-01-02")]
    [InlineData("2026-1-01","2026-01-01")]
    [InlineData(null,"2026-01-01")]
    [InlineData("9999-12-31","9999-12-31")]
    public async Task Invalid_dates_never_access_a_source(string? from,string? to)
    {
        var reader=new Reader(); var result=await new GetMarketingAnalyticsHandler(new Registry(),reader,TimeProvider.System).HandleAsync(new("read",from,to),default);
        Assert.Equal(ErrorKind.Validation,result.Error!.Kind);Assert.Equal(0,reader.Calls);
    }
    [Fact] public async Task Authorization_is_checked_before_query_validation_or_source_access()
    {
        var reader=new Reader();var result=await new GetMarketingAnalyticsHandler(new Registry(),reader,TimeProvider.System).HandleAsync(new("write",null,null),default);
        Assert.Equal(ErrorKind.Unauthorized,result.Error!.Kind);Assert.Equal(0,reader.Calls);
    }
    [Fact] public async Task Inclusive_Tehran_day_is_converted_to_half_open_UTC_and_project_cannot_be_overridden()
    {
        var reader=new Reader();var result=await new GetMarketingAnalyticsHandler(new Registry(),reader,TimeProvider.System).HandleAsync(new("read","2026-11-25","2026-11-25"),default);
        Assert.True(result.IsSuccess);Assert.Equal("tenant-a",reader.Project);
        Assert.Equal(DateTimeOffset.Parse("2026-11-24T20:30:00Z"),reader.Start);
        Assert.Equal(DateTimeOffset.Parse("2026-11-25T20:30:00Z"),reader.End);
        Assert.True(result.Value!.Truncated);Assert.False(result.Value.Sources[0].Available);Assert.Equal("IRT",result.Value.Currency);
    }
    [Fact] public async Task Exactly_366_days_are_allowed_and_partial_failure_is_preserved()
    {
        var reader=new Reader();var result=await new GetMarketingAnalyticsHandler(new Registry(),reader,TimeProvider.System).HandleAsync(new("read","2024-01-01","2024-12-31"),default);
        Assert.True(result.IsSuccess);Assert.Equal(366, (reader.End-reader.Start).TotalDays);
        Assert.Equal("view_unavailable",result.Value!.Sources[0].Error);Assert.True(result.Value.Sources[1].Available);
    }
}
