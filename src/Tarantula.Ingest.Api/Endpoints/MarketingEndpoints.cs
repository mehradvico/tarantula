using Tarantula.Application.Abstractions;
using Tarantula.Application.Analytics;
using Tarantula.Application.Common;
namespace Tarantula.Ingest.Api.Endpoints;
public static class MarketingEndpoints
{
    // One shared concurrency gate bounds expensive reads; the existing read policy also applies.
    private static readonly SemaphoreSlim Reads = new(2, 2);
    public static IEndpointRouteBuilder MapMarketingAnalytics(this IEndpointRouteBuilder app)
    {
        app.MapGet("/v1/analytics/marketing", ReadAsync).RequireCors(Program.ReadCorsPolicy)
            .RequireRateLimiting(Program.ReadRateLimitPolicy);
        return app;
    }
    private static async Task<IResult> ReadAsync(HttpContext http,
        IQueryHandler<GetMarketingAnalyticsQuery, MarketingReport> handler, CancellationToken ct)
    {
        http.Response.Headers.CacheControl = "no-store";
        var key = http.Request.Headers[LiveEndpoints.ReadKeyHeader].FirstOrDefault();
        if (string.IsNullOrWhiteSpace(key)) return Results.Json(new { error = "missing_read_key" }, statusCode: 401);
        if (!await Reads.WaitAsync(0, ct)) return Results.StatusCode(429);
        try
        {
            var result = await handler.HandleAsync(new(key, http.Request.Query["from"].FirstOrDefault(),
                http.Request.Query["to"].FirstOrDefault()), ct);
            if (result.Error is { } error) return Results.Json(new { error = error.Code, message = error.Message },
                statusCode: error.Kind == ErrorKind.Unauthorized ? 401 : error.Kind == ErrorKind.Validation ? 400 : 503);
            http.Response.Headers["X-Tarantula-Truncated"] = result.Value!.Truncated ? "true" : "false";
            http.Response.Headers["X-Tarantula-Generated-At"] = result.Value.GeneratedAt.ToString("O");
            return Results.Json(result.Value);
        }
        finally { Reads.Release(); }
    }
}
