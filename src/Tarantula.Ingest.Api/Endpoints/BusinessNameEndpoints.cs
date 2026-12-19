using Tarantula.Application.Abstractions;

namespace Tarantula.Ingest.Api.Endpoints;

public static class BusinessNameEndpoints
{
    private static readonly SemaphoreSlim Reads = new(2, 2);

    public static IEndpointRouteBuilder MapBusinessNames(this IEndpointRouteBuilder app)
    {
        app.MapPost("/v1/business/names", ReadAsync).RequireCors(Program.ReadCorsPolicy)
            .RequireRateLimiting(Program.ReadRateLimitPolicy);
        return app;
    }

    private static async Task<IResult> ReadAsync(HttpContext http, BusinessNamesRequest request,
        IProjectRegistry projects, IBusinessNameReader reader, CancellationToken ct)
    {
        http.Response.Headers.CacheControl = "no-store";
        var key = http.Request.Headers[LiveEndpoints.ReadKeyHeader].FirstOrDefault();
        if (string.IsNullOrWhiteSpace(key)) return Results.Json(new { error = "missing_read_key" }, statusCode: 401);
        var project = await projects.FindByReadKeyAsync(key, ct);
        if (project is null) return Results.Json(new { error = "unknown_read_key" }, statusCode: 401);
        if (project.Id != "pastil") return Results.Json(new { error = "project_not_connected" }, statusCode: 403);
        if (request.References is null || request.References.Count > 250 || request.References.Any(r => !BusinessNameRules.IsValid(r)))
            return Results.Json(new { error = "invalid_name_references" }, statusCode: 400);
        if (!await Reads.WaitAsync(0, ct)) return Results.StatusCode(429);
        try { return Results.Json(await reader.ReadAsync(request.References, ct)); }
        finally { Reads.Release(); }
    }
}
