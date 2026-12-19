using Tarantula.Application.Abstractions;
using Tarantula.Application.Common;
using Tarantula.Application.Reporting;
namespace Tarantula.Ingest.Api.Endpoints;
public static class BiReportEndpoints
{
    public static IEndpointRouteBuilder MapBiReports(this IEndpointRouteBuilder app)
    {
        app.MapGet("/v1/reports/catalog",Catalog).RequireCors(Program.ReadCorsPolicy).RequireRateLimiting(Program.ReadRateLimitPolicy);
        app.MapPost("/v1/reports/query",Query).RequireCors(Program.ReadCorsPolicy).RequireRateLimiting(Program.BiRateLimitPolicy);
        return app;
    }
    private static async Task<IResult> Catalog(HttpContext http,IQueryHandler<GetBiCatalogQuery,BiCatalog> handler,CancellationToken ct)
    {
        http.Response.Headers.CacheControl="no-store";
        var key=http.Request.Headers[LiveEndpoints.ReadKeyHeader].FirstOrDefault();
        if(string.IsNullOrWhiteSpace(key))return Results.Json(new{error="missing_read_key"},statusCode:401);
        return ToResult(await handler.HandleAsync(new(key),ct));
    }
    private static async Task<IResult> Query(HttpContext http,BiQuerySpec? body,IQueryHandler<GetBiReportQuery,BiReport> handler,CancellationToken ct)
    {
        http.Response.Headers.CacheControl="no-store";
        var key=http.Request.Headers[LiveEndpoints.ReadKeyHeader].FirstOrDefault();
        if(string.IsNullOrWhiteSpace(key))return Results.Json(new{error="missing_read_key"},statusCode:401);
        return ToResult(await handler.HandleAsync(new(key,body),ct));
    }
    private static IResult ToResult<T>(Result<T> result)=>result.Error is {} error
        ?Results.Json(new{error=error.Code,message=error.Message},statusCode:error.Kind switch{
            ErrorKind.Validation=>400,ErrorKind.Unauthorized=>401,ErrorKind.Forbidden=>403,ErrorKind.Unavailable=>503,_=>500})
        :Results.Json(result.Value);
}
