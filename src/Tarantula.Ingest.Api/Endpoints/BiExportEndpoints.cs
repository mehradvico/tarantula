using System.Globalization;
using System.Text.Json;
using Tarantula.Application.Abstractions;
using Tarantula.Application.Common;
using Tarantula.Application.Reporting;

namespace Tarantula.Ingest.Api.Endpoints;

public static class BiExportEndpoints
{
    private sealed record ExportRequest(BiQuerySpec? Query, string? Format = "csv", string? Language = "fa");

    public static IEndpointRouteBuilder MapBiExports(this IEndpointRouteBuilder app)
    {
        app.MapPost("/v1/reports/export", Export)
            .RequireCors(Program.ReadCorsPolicy).RequireRateLimiting(Program.BiRateLimitPolicy);
        return app;
    }

    private static async Task<IResult> Export(HttpContext http, IProjectRegistry projects,
        IQueryHandler<GetBiExportQuery, BiExportFile> handler, CancellationToken ct)
    {
        http.Response.Headers.CacheControl = "no-store";
        http.Response.Headers["X-Content-Type-Options"] = "nosniff";
        var key = http.Request.Headers[LiveEndpoints.ReadKeyHeader].FirstOrDefault();
        if (string.IsNullOrWhiteSpace(key) || await projects.FindByReadKeyAsync(key, ct) is null)
            return Results.Json(new { error = "unknown_read_key" }, statusCode: 401);

        if (!http.Request.HasJsonContentType())
            return Results.Json(new { error = "invalid_report_export" }, statusCode: 400);

        ExportRequest? request;
        try { request = await http.Request.ReadFromJsonAsync<ExportRequest>(ct); }
        catch (Exception error) when (error is JsonException or BadHttpRequestException or NotSupportedException or InvalidOperationException)
        { return Results.Json(new { error = "invalid_report_export" }, statusCode: 400); }
        if (request is null) return Results.Json(new { error = "invalid_report_export" }, statusCode: 400);

        var result = await handler.HandleAsync(new(key, request.Query, request.Format, request.Language), ct);
        if (result.Error is { } failure)
            return Results.Json(new { error = failure.Code }, statusCode: failure.Kind switch
            {
                ErrorKind.Unauthorized => 401, ErrorKind.Forbidden => 403, ErrorKind.Validation => 400,
                ErrorKind.TooLarge => 413, ErrorKind.Unavailable => 503, _ => 500
            });
        var file = result.Value!;
        http.Response.Headers["X-Tarantula-Truncated"] = file.Truncated ? "true" : "false";
        http.Response.Headers["X-Tarantula-Generated-At"] = file.GeneratedAt.ToUniversalTime().ToString("O", CultureInfo.InvariantCulture);
        return Results.File(file.Content, file.ContentType, file.FileName, enableRangeProcessing: false);
    }
}
