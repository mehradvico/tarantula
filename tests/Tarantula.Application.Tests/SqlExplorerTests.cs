using Tarantula.Application.Abstractions;
using Tarantula.Application.Common;
using Tarantula.Application.Reporting;
namespace Tarantula.Application.Tests;
public sealed class SqlExplorerTests
{
    private sealed class Registry:IProjectRegistry
    {
        public Task<ProjectInfo?> FindByWriteKeyAsync(string key,CancellationToken ct)=>Task.FromResult<ProjectInfo?>(null);
        public Task<ProjectInfo?> FindByReadKeyAsync(string key,CancellationToken ct)=>Task.FromResult<ProjectInfo?>(key=="private"?new("project-a","A",[]):null);
    }
    private sealed class Reader:IReadOnlySqlReader
    {
        public string? Project;public bool Fail;
        public Task<Result<SqlSourceSchema>> ProbeAsync(string project,SqlSourceSpec? source,CancellationToken ct){Project=project;return Task.FromResult(Result<SqlSourceSchema>.Success(new([],false)));}
        public Task<Result<SqlGrid>> QueryAsync(string project,SqlQuerySpec spec,CancellationToken ct){Project=project;return Task.FromResult(Fail?Result<SqlGrid>.Failure(ErrorKind.Unavailable,"sql_source_unavailable","Source unavailable."):Result<SqlGrid>.Success(new([new("value","decimal")],[["9007199254740993.123456789"]],false,false)));}
    }
    private static SqlQuerySpec Valid()=>new(null,"SELECT 1",[],100);
    [Fact]
    public async Task Authentication_is_first_and_the_project_comes_only_from_the_private_key()
    {
        var reader=new Reader();var handler=new SqlExplorerHandler(new Registry(),reader,TimeProvider.System);
        Assert.Equal(ErrorKind.Unauthorized,(await handler.QueryAsync("write",null,default)).Error!.Kind);Assert.Null(reader.Project);
        var result=await handler.QueryAsync("private",Valid(),default);Assert.True(result.IsSuccess);Assert.Equal("project-a",reader.Project);Assert.Equal("9007199254740993.123456789",result.Value!.Data.Rows[0][0]);
    }
    [Fact]
    public async Task Invalid_limits_sql_and_parameter_values_are_rejected_before_the_reader()
    {
        var reader=new Reader();var handler=new SqlExplorerHandler(new Registry(),reader,TimeProvider.System);
        foreach(var spec in new[]{Valid() with{Limit=1001},Valid() with{Sql=new string('x',12001)},Valid() with{Parameters=[new("id","number","NaN")]},Valid() with{Parameters=[new("id","number","1e-40")]},Valid() with{Parameters=[new("id","number","0.123456789012345678901234567891234")]},Valid() with{Parameters=[new("__tk_limit","number","1")]},Valid() with{Parameters=[new("id","text","x"),new("ID","text","y")]}})
        {Assert.Equal(ErrorKind.Validation,(await handler.QueryAsync("private",spec,default)).Error!.Kind);Assert.Null(reader.Project);}
    }
    [Fact]
    public async Task Source_failures_are_not_empty_success_and_null_profile_means_server_configured_source_only()
    {
        var reader=new Reader{Fail=true};var handler=new SqlExplorerHandler(new Registry(),reader,TimeProvider.System);
        Assert.Equal(ErrorKind.Unavailable,(await handler.QueryAsync("private",Valid(),default)).Error!.Kind);
        Assert.True((await handler.ProbeAsync("private",null,default)).IsSuccess);
        Assert.Equal(ErrorKind.Validation,(await handler.ProbeAsync("private",new("Server=x",["bad.schema"]),default)).Error!.Kind);
    }
}
