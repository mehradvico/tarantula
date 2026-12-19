using Tarantula.Application.Abstractions;
using Tarantula.Application.Business;
using Tarantula.Application.Common;

namespace Tarantula.Ingest.Api.Endpoints;

public static class BusinessHistoryEndpoints
{
    private static readonly SemaphoreSlim Reads = new(2, 2);

    public static IEndpointRouteBuilder MapBusinessHistory(this IEndpointRouteBuilder app)
    {
        app.MapGet("/v1/business/history", ReadAsync).RequireCors(Program.ReadCorsPolicy)
            .RequireRateLimiting(Program.ReadRateLimitPolicy);
        return app;
    }

    private static async Task<IResult> ReadAsync(HttpContext http,
        IQueryHandler<GetBusinessHistoryQuery, BusinessHistoryReport> handler, CancellationToken ct)
    {
        http.Response.Headers.CacheControl = "no-store";
        var key = http.Request.Headers[LiveEndpoints.ReadKeyHeader].FirstOrDefault();
        if (string.IsNullOrWhiteSpace(key)) return Results.Json(new { error = "missing_read_key" }, statusCode: 401);
        if (!await Reads.WaitAsync(0, ct)) return Results.StatusCode(429);
        try
        {
            var query = http.Request.Query;
            var result = await handler.HandleAsync(new(key, query["dataset"].FirstOrDefault(),
                query["from"].FirstOrDefault(), query["to"].FirstOrDefault(), query["userId"].FirstOrDefault(),
                query["after"].FirstOrDefault(), query["take"].FirstOrDefault()), ct);
            if (result.Error is { } error)
                return Results.Json(new { error = error.Code }, statusCode: error.Kind switch
                {
                    ErrorKind.Unauthorized => 401, ErrorKind.Forbidden => 403, ErrorKind.Validation => 400, _ => 503
                });
            return Results.Json(result.Value);
        }
        finally { Reads.Release(); }
    }
}
