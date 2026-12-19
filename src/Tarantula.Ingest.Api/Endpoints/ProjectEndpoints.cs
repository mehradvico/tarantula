using Tarantula.Application.Abstractions;
using Tarantula.Ingest.Api.Contracts;

namespace Tarantula.Ingest.Api.Endpoints;

internal static class ProjectEndpoints
{
    public static void MapProject(this IEndpointRouteBuilder app) => app.MapGet("/v1/project", ReportAsync)
        .RequireCors(Program.ReadCorsPolicy).RequireRateLimiting(Program.ReadRateLimitPolicy);

    private static async Task<IResult> ReportAsync(HttpContext http, IProjectRegistry registry, CancellationToken ct)
    {
        http.Response.Headers.CacheControl = "no-store";
        var readKey = http.Request.Headers[LiveEndpoints.ReadKeyHeader].FirstOrDefault();
        var project = readKey is null ? null : await registry.FindByReadKeyAsync(readKey, ct);
        if (project is null)
            return Results.Json(new ErrorResponse("unknown_read_key", "Unknown read key."), CollectEndpoints.Json, statusCode: 401);

        var publicKey = http.Request.Headers["X-Tarantula-Write-Key"].FirstOrDefault();
        var writer = publicKey is null ? null : await registry.FindByWriteKeyAsync(publicKey, ct);
        return Results.Json(new { project.Id, project.Name, project.AllowedOrigins, writeKeyMatches = writer?.Id == project.Id }, CollectEndpoints.Json);
    }
}
