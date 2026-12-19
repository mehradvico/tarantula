using Tarantula.Application.Abstractions;
using Tarantula.Application.Common;
using Tarantula.Application.Growth;
namespace Tarantula.Ingest.Api.Endpoints;
public static class GrowthMeasureEndpoints
{
    public static IEndpointRouteBuilder MapGrowthMeasures(this IEndpointRouteBuilder app){app.MapPost("/v1/growth/measure",Read).RequireCors(Program.ReadCorsPolicy).RequireRateLimiting(Program.BiRateLimitPolicy);return app;}
    private static async Task<IResult> Read(HttpContext http,GrowthMeasureSpec? body,IQueryHandler<GetGrowthMeasureQuery,GrowthMeasureReport> handler,CancellationToken ct)
    {
        http.Response.Headers.CacheControl="no-store";var key=http.Request.Headers[LiveEndpoints.ReadKeyHeader].FirstOrDefault();if(string.IsNullOrWhiteSpace(key))return Results.Json(new{error="missing_read_key"},statusCode:401);
        var result=await handler.HandleAsync(new(key,body),ct);return result.Error is {} error?Results.Json(new{error=error.Code},statusCode:error.Kind switch{ErrorKind.Validation=>400,ErrorKind.Unauthorized=>401,ErrorKind.Forbidden=>403,ErrorKind.Unavailable=>503,_=>500}):Results.Json(result.Value);
    }
}
