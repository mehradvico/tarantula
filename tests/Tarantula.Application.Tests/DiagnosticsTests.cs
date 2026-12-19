using Tarantula.Application.Abstractions;
using Tarantula.Application.Diagnostics;
namespace Tarantula.Application.Tests;
public sealed class DiagnosticsTests
{
    private sealed class Registry:IProjectRegistry
    {
        public Task<ProjectInfo?> FindByWriteKeyAsync(string key,CancellationToken ct)=>Task.FromResult<ProjectInfo?>(null);
        public Task<ProjectInfo?> FindByReadKeyAsync(string key,CancellationToken ct)=>Task.FromResult<ProjectInfo?>(key=="read"?new("project-a","A",[]):null);
    }
    private sealed class Clock:TimeProvider{public override DateTimeOffset GetUtcNow()=>new(2026,11,22,0,0,0,TimeSpan.Zero);}
    private sealed class Reader:IDiagnosticsReader
    {
        public string? Project;public DiagnosticSpec? Spec;public DateTimeOffset At;public bool Available=true;
        public Task<DiagnosticsData> ReadAsync(string project,DiagnosticSpec spec,DateTimeOffset at,CancellationToken ct){Project=project;Spec=spec;At=at;return Task.FromResult(new DiagnosticsData(Available,2,1,[],[],false));}
    }
    [Fact]
    public async Task Authentication_precedes_query_validation_and_project_comes_only_from_registry()
    {
        var data=new Reader();var handler=new GetDiagnosticsHandler(new Registry(),data,new Clock());
        Assert.Equal("unknown_read_key",(await handler.HandleAsync(new("write",new("bad",999,"private")),default)).Error!.Code);Assert.Null(data.Project);
        var result=await handler.HandleAsync(new("read",new("errors",7,"2.0")),default);Assert.True(result.IsSuccess);Assert.Equal("project-a",data.Project);Assert.Equal(new Clock().GetUtcNow(),data.At);Assert.Equal(2,result.Value!.Events);
    }
    [Theory]
    [InlineData("raw",7,null)]
    [InlineData("errors",365,null)]
    [InlineData("performance",30,"bad version")]
    [InlineData("errors",7,"v2\n")]
    public async Task Invalid_queries_never_read_data(string kind,int days,string? version)
    {
        var data=new Reader();var result=await new GetDiagnosticsHandler(new Registry(),data,new Clock()).HandleAsync(new("read",new(kind,days,version)),default);Assert.Equal("invalid_diagnostics_query",result.Error!.Code);Assert.Null(data.Project);
    }
    [Fact]
    public async Task Source_failure_is_an_unavailable_result_not_zero_metrics()
    {
        var result=await new GetDiagnosticsHandler(new Registry(),new Reader{Available=false},new Clock()).HandleAsync(new("read",new("performance",30,null)),default);Assert.Equal("diagnostics_source_unavailable",result.Error!.Code);
    }
}
