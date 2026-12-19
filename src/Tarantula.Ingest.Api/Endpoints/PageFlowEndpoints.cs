using System.Globalization;
using Tarantula.Application.Abstractions;
namespace Tarantula.Ingest.Api.Endpoints;
internal static class PageFlowEndpoints
{
    public sealed record FlowRequest(int Days,string[]? Trail,string? SnapshotAt);
    public static IEndpointRouteBuilder MapPageFlow(this IEndpointRouteBuilder app)
    {
        app.MapPost("/v1/analytics/flow",async(HttpContext http,FlowRequest body,IProjectRegistry projects,IPageFlowReader reader,ILoggerFactory logs,CancellationToken ct)=>{
            http.Response.Headers.CacheControl="no-store";
            var key=http.Request.Headers[LiveEndpoints.ReadKeyHeader].FirstOrDefault();if(string.IsNullOrWhiteSpace(key))return Results.Unauthorized();
            var project=await projects.FindByReadKeyAsync(key,ct);if(project is null)return Results.Unauthorized();
            var trail=body.Trail??[];if(body.Days is not (7 or 30)||trail.Length>6||trail.Any(path=>path is null||path.Length is <1 or >500||!path.StartsWith('/')||path.StartsWith("//",StringComparison.Ordinal)||path.Contains('?')||path.Contains('#')||path.Contains('\\')||path.Any(char.IsControl)))return Results.BadRequest(new{error="invalid_flow_query"});
            var now=DateTimeOffset.UtcNow;var snapshot=now;
            if(body.SnapshotAt is not null&&(!DateTimeOffset.TryParse(body.SnapshotAt,CultureInfo.InvariantCulture,DateTimeStyles.None,out snapshot)||snapshot>now||snapshot<now.AddHours(-1)))return Results.BadRequest(new{error="invalid_flow_snapshot"});
            try{return Results.Ok(await reader.GetAsync(project.Id,body.Days,trail,snapshot,ct));}
            catch(Exception error)when(!ct.IsCancellationRequested){logs.CreateLogger("PageFlow").LogWarning("Page flow unavailable ({ErrorType}).",error.GetType().Name);return Results.Json(new{error="flow_report_unavailable"},statusCode:503);}
        }).RequireCors(Program.ReadCorsPolicy).RequireRateLimiting(Program.BiRateLimitPolicy);
        return app;
    }
}
