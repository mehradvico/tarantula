using Tarantula.Application.Abstractions;
using Tarantula.Application.Common;
using Tarantula.Application.Diagnostics;
namespace Tarantula.Ingest.Api.Endpoints;
public static class DiagnosticEndpoints
{
    public static IEndpointRouteBuilder MapDiagnostics(this IEndpointRouteBuilder app)
    {app.MapGet("/v1/diagnostics",Report).RequireCors(Program.ReadCorsPolicy).RequireRateLimiting(Program.BiRateLimitPolicy);return app;}
    private static async Task<IResult> Report(HttpContext http,IQueryHandler<GetDiagnosticsQuery,DiagnosticsReport> handler,CancellationToken ct)
    {
        http.Response.Headers.CacheControl="no-store";var key=http.Request.Headers[LiveEndpoints.ReadKeyHeader].FirstOrDefault();
        if(string.IsNullOrWhiteSpace(key))return Results.Json(new{error="missing_read_key"},statusCode:401);
        var kind=http.Request.Query.TryGetValue("kind",out var kinds)?(kinds.Count==1?kinds[0]:null):"errors";
        var rawDays=http.Request.Query.TryGetValue("days",out var values)?(values.Count==1?values[0]:null):"7";
        var days=int.TryParse(rawDays,System.Globalization.NumberStyles.None,System.Globalization.CultureInfo.InvariantCulture,out var parsed)?parsed:-1;
        var version=http.Request.Query.TryGetValue("version",out var versions)?(versions.Count==1?versions[0]:"invalid version"):null;
        var result=await handler.HandleAsync(new(key,new(kind??"invalid",days,version)),ct);
        return result.Error is {} error?Results.Json(new{error=error.Code,message=error.Message},statusCode:error.Kind switch{ErrorKind.Unauthorized=>401,ErrorKind.Validation=>400,ErrorKind.Unavailable=>503,_=>500}):Results.Json(result.Value);
    }
}
