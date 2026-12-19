using Tarantula.Application.Abstractions;
using Tarantula.Application.Reporting;

namespace Tarantula.Application.Tests;

public sealed class BiReportTests
{
    private sealed class Registry : IProjectRegistry
    {
        public Task<ProjectInfo?> FindByWriteKeyAsync(string key,CancellationToken ct)=>Task.FromResult<ProjectInfo?>(null);
        public Task<ProjectInfo?> FindByReadKeyAsync(string key,CancellationToken ct)=>Task.FromResult<ProjectInfo?>(key=="pastil"?new("pastil","Pastil",[]):key=="demo"?new("demo","Demo",[]):null);
    }
    private sealed class Reader : IBiReportReader
    {
        public string? Project;public DateTimeOffset At;public BiQuerySpec? Spec;public bool Available=true;
        public Task<BiReportData> ReadAsync(string project,BiQuerySpec spec,DateTimeOffset at,CancellationToken ct)
        {Project=project;Spec=spec;At=at;return Task.FromResult(new BiReportData(Available,[],false));}
    }
    private sealed class Clock:TimeProvider {public override DateTimeOffset GetUtcNow()=>new(2026,11,22,12,0,0,TimeSpan.Zero);}
    private static BiQuerySpec Query()=>new("events",7,["day"],["events","users"],[],"events",true,100);
    [Fact]
    public async Task Unknown_key_and_foreign_business_project_never_query_a_source()
    {
        var reader=new Reader();var handler=new GetBiReportHandler(new Registry(),reader,new Clock());
        Assert.Equal("unknown_read_key",(await handler.HandleAsync(new("write-key",Query()),default)).Error!.Code);
        Assert.Equal("project_not_supported",(await handler.HandleAsync(new("demo",Query() with{Dataset="product_sales",Dimensions=["product"],Measures=["orders"],SortBy="orders"}),default)).Error!.Code);
        Assert.Null(reader.Project);
    }
    [Fact]
    public async Task Catalog_exposes_only_the_current_projects_approved_sources()
    {
        var handler=new GetBiCatalogHandler(new Registry());
        Assert.Single((await handler.HandleAsync(new("demo"),default)).Value!.Datasets);
        Assert.Equal(3,(await handler.HandleAsync(new("pastil"),default)).Value!.Datasets.Count);
        Assert.Equal("unknown_read_key",(await handler.HandleAsync(new("bad"),default)).Error!.Code);
    }
    [Fact]
    public async Task Valid_query_uses_server_project_clock_and_source_failure_is_not_zero()
    {
        var reader=new Reader();var handler=new GetBiReportHandler(new Registry(),reader,new Clock());
        var result=await handler.HandleAsync(new("demo",Query()),default);
        Assert.True(result.IsSuccess);Assert.Equal("demo",reader.Project);Assert.Equal(new Clock().GetUtcNow(),reader.At);
        Assert.Equal(new[]{"day","events","users"},result.Value!.Columns.Select(c=>c.Id));
        reader.Available=false;
        Assert.Equal("report_source_unavailable",(await handler.HandleAsync(new("demo",Query()),default)).Error!.Code);
    }
    [Fact]
    public void Query_rules_reject_unapproved_identifiers_shapes_dates_and_resource_limits()
    {
        var invalid=new[]{Query() with{Dataset="dbo.Users"},Query() with{Dimensions=["user_id"]},Query() with{Measures=["password"]},
            Query() with{Days=365},Query() with{Limit=1001},Query() with{Dimensions=["day","page","event","referrer","country","private"]},
            Query() with{Measures=["events","events"]},Query() with{SortBy="users; DROP TABLE events"},
            Query() with{Filters=[new("users","contains","1")]},Query() with{Filters=[new("day","eq","2026-99-99")]},
            Query() with{Filters=[new("users","gte","-1")]},Query() with{Filters=[new("page","contains","")]}};
        foreach(var spec in invalid)Assert.NotNull(BiQueryRules.Validate(spec));
    }
    [Fact]
    public void No_group_totals_and_literal_filter_values_are_valid_but_raw_identifiers_are_not()
    {
        Assert.Null(BiQueryRules.Validate(Query() with{Dimensions=[],SortBy="users"}));
        Assert.Null(BiQueryRules.Validate(Query() with{Filters=[new("page","contains","x' OR 1=1 --")] }));
        Assert.NotNull(BiQueryRules.Validate(Query() with{Filters=[new("page) OR 1=1","eq","x")]}));
        Assert.NotNull(BiQueryRules.Validate(Query() with{Filters=[new("sessions","gte","1")]}));
    }
    [Fact]
    public void Calendar_range_and_five_grouping_dimensions_are_validated_together()
    {
        var spec=Query() with{From="2026-01-01",To="2026-12-31",GroupBy="week",Dimensions=["day","event","page","referrer","country"]};
        Assert.Null(BiQueryRules.Validate(spec));
        Assert.Null(BiQueryRules.Validate(spec with{From="2024-01-01",To="2024-12-31"}));
        foreach(var invalid in new[]{spec with{From="2026-02-30"},spec with{To=null},spec with{From=null},spec with{To="2027-01-02"},spec with{From="2026-12-31",To="2026-01-01"},spec with{GroupBy="week; DROP"}})Assert.NotNull(BiQueryRules.Validate(invalid));
        var normalized=BiQueryRules.Normalize(spec);Assert.Equal("2026-01-01",normalized.From);Assert.Equal("week",normalized.GroupBy);
        Assert.Null(BiQueryRules.Validate(new("service_bookings",7,["day","kind","vendor","service","package"],["bookings"],[],"day",From:"2026-01-01",To:"2026-01-31",GroupBy:"month")));
    }
}
