using System.Text.Json;
using Tarantula.Application.Abstractions;
using Tarantula.Application.Common;
using Tarantula.Application.Reporting;
namespace Tarantula.Ingest.Api.Endpoints;
public static class SqlExplorerEndpoints
{
    private sealed record ProbeRequest(SqlSourceSpec? Source);
    public static IEndpointRouteBuilder MapSqlExplorer(this IEndpointRouteBuilder app)
    {
        app.MapPost("/v1/bi/schema",Probe).RequireCors(Program.ReadCorsPolicy).RequireRateLimiting(Program.BiRateLimitPolicy);
        app.MapPost("/v1/bi/sql",Query).RequireCors(Program.ReadCorsPolicy).RequireRateLimiting(Program.BiRateLimitPolicy);
        return app;
    }
    private static async Task<string?> Authorize(HttpContext http,IProjectRegistry projects,CancellationToken ct)
    {
        http.Response.Headers.CacheControl="no-store";
        var key=http.Request.Headers[LiveEndpoints.ReadKeyHeader].FirstOrDefault();
        return !string.IsNullOrWhiteSpace(key)&&await projects.FindByReadKeyAsync(key,ct) is not null?key:null;
    }
    private static IResult Response<T>(Result<T> result)=>result.Error is {} error?Results.Json(new{error=error.Code},statusCode:error.Kind switch{ErrorKind.Unauthorized=>401,ErrorKind.Forbidden=>403,ErrorKind.Validation=>400,ErrorKind.TooLarge=>413,ErrorKind.Unavailable=>503,_=>500}):Results.Json(result.Value);
    private static async Task<IResult> Probe(HttpContext http,IProjectRegistry projects,SqlExplorerHandler handler,CancellationToken ct)
    {
        var key=await Authorize(http,projects,ct);if(key is null)return Results.Json(new{error="unknown_read_key"},statusCode:401);
        try{var request=await http.Request.ReadFromJsonAsync<ProbeRequest>(ct);return request is null?Results.Json(new{error="invalid_sql_source"},statusCode:400):Response(await handler.ProbeAsync(key,request.Source,ct));}
        catch(Exception error) when(error is JsonException or BadHttpRequestException or NotSupportedException){return Results.Json(new{error="invalid_sql_source"},statusCode:400);}
    }
    private static async Task<IResult> Query(HttpContext http,IProjectRegistry projects,SqlExplorerHandler handler,CancellationToken ct)
    {
        var key=await Authorize(http,projects,ct);if(key is null)return Results.Json(new{error="unknown_read_key"},statusCode:401);
        try{var request=await http.Request.ReadFromJsonAsync<SqlQuerySpec>(ct);return Response(await handler.QueryAsync(key,request,ct));}
        catch(Exception error) when(error is JsonException or BadHttpRequestException or NotSupportedException){return Results.Json(new{error="invalid_sql_query"},statusCode:400);}
    }
}
