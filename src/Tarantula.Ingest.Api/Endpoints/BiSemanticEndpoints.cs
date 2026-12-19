using System.Text.Json;
using Tarantula.Application.Abstractions;
using Tarantula.Application.Common;
using Tarantula.Application.Reporting;

namespace Tarantula.Ingest.Api.Endpoints;

public static class BiSemanticEndpoints
{
    public static IEndpointRouteBuilder MapBiSemanticModels(this IEndpointRouteBuilder app)
    {
        app.MapGet("/v1/reports/models", Catalog).RequireCors(Program.ReadCorsPolicy).RequireRateLimiting(Program.ReadRateLimitPolicy);
        app.MapPost("/v1/reports/metrics", Query).RequireCors(Program.ReadCorsPolicy).RequireRateLimiting(Program.BiRateLimitPolicy);
        return app;
    }

    private static async Task<IResult> Catalog(HttpContext http, IQueryHandler<GetBiModelsQuery, BiSemanticCatalog> handler, CancellationToken ct)
    {
        http.Response.Headers.CacheControl = "no-store";
        var key = http.Request.Headers[LiveEndpoints.ReadKeyHeader].FirstOrDefault();
        if (string.IsNullOrWhiteSpace(key)) return Results.Json(new { error = "unknown_read_key" }, statusCode: 401);
        return Response(await handler.HandleAsync(new(key), ct));
    }

    private static async Task<IResult> Query(HttpContext http, IProjectRegistry projects,
        IQueryHandler<GetBiMetricsQuery, BiMetricReport> handler, CancellationToken ct)
    {
        http.Response.Headers.CacheControl = "no-store";
        var key = http.Request.Headers[LiveEndpoints.ReadKeyHeader].FirstOrDefault();
        if (string.IsNullOrWhiteSpace(key) || await projects.FindByReadKeyAsync(key, ct) is null)
            return Results.Json(new { error = "unknown_read_key" }, statusCode: 401);
        if (!http.Request.HasJsonContentType()) return Results.Json(new { error = "invalid_metric_query" }, statusCode: 400);
        BiMetricQuery? request;
        try { request = await http.Request.ReadFromJsonAsync<BiMetricQuery>(ct); }
        catch (Exception error) when (error is JsonException or BadHttpRequestException or NotSupportedException or InvalidOperationException)
        { return Results.Json(new { error = "invalid_metric_query" }, statusCode: 400); }
        return Response(await handler.HandleAsync(new(key, request), ct));
    }

    private static IResult Response<T>(Result<T> result) => result.Error is { } error
        ? Results.Json(new { error = error.Code }, statusCode: error.Kind switch
        {
            ErrorKind.Unauthorized => 401, ErrorKind.Forbidden => 403, ErrorKind.Validation => 400,
            ErrorKind.TooLarge => 413, ErrorKind.Unavailable => 503, _ => 500
        }) : Results.Json(result.Value);
}
