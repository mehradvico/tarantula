using Tarantula.Application.Abstractions;
using Tarantula.Application.Analytics;
using Tarantula.Application.Common;
using Tarantula.Ingest.Api.Contracts;

namespace Tarantula.Ingest.Api.Endpoints;

internal static class EventAnalyticsEndpoints
{
    public static IEndpointRouteBuilder MapEventAnalytics(this IEndpointRouteBuilder app)
    {
        app.MapGet("/v1/analytics/events", GetAsync)
            .RequireCors(Program.ReadCorsPolicy)
            .RequireRateLimiting(Program.ReadRateLimitPolicy);
        app.MapGet("/v1/analytics/acquisition", GetAcquisitionAsync)
            .RequireCors(Program.ReadCorsPolicy)
            .RequireRateLimiting(Program.ReadRateLimitPolicy);
        app.MapGet("/v1/analytics/ecommerce", GetEcommerceAsync)
            .RequireCors(Program.ReadCorsPolicy)
            .RequireRateLimiting(Program.ReadRateLimitPolicy);
        app.MapGet("/v1/analytics/vendor-performance", GetVendorPerformanceAsync)
            .RequireCors(Program.ReadCorsPolicy)
            .RequireRateLimiting(Program.ReadRateLimitPolicy);
        app.MapGet("/v1/analytics/vendor-traffic", GetVendorTrafficAsync)
            .RequireCors(Program.ReadCorsPolicy)
            .RequireRateLimiting(Program.ReadRateLimitPolicy);
        app.MapGet("/v1/analytics/vendor-attribution", GetVendorAttributionAsync)
            .RequireCors(Program.ReadCorsPolicy)
            .RequireRateLimiting(Program.ReadRateLimitPolicy);
        app.MapPost("/v1/analytics/behavior", GetBehaviorAsync)
            .RequireCors(Program.ReadCorsPolicy)
            .RequireRateLimiting(Program.ReadRateLimitPolicy);
        app.MapGet("/v1/analytics/goals", GetGoalAsync)
            .RequireCors(Program.ReadCorsPolicy)
            .RequireRateLimiting(Program.ReadRateLimitPolicy);
        return app;
    }

    private sealed record BehaviorRequest(string? Kind, int? Days, string[]? Events, int? WindowMinutes, string? Match, int? Minimum);

    private static async Task<IResult> GetBehaviorAsync(HttpContext http, BehaviorRequest body,
        IQueryHandler<GetBehaviorReportQuery, BehaviorReport> handler, CancellationToken ct)
    {
        var key = http.Request.Headers[LiveEndpoints.ReadKeyHeader].FirstOrDefault();
        if (string.IsNullOrWhiteSpace(key)) return Failure(401, "missing_read_key", "Send the read key.");
        return ToResult(await handler.HandleAsync(new(key, body.Days, body.Kind ?? "", body.Events,
            body.WindowMinutes ?? 60, body.Match ?? "all", body.Minimum ?? 1), ct));
    }

    private static async Task<IResult> GetVendorAttributionAsync(HttpContext http,
        IQueryHandler<GetVendorAttributionQuery, VendorAttributionReport> handler, CancellationToken ct)
    {
        var key = http.Request.Headers[LiveEndpoints.ReadKeyHeader].FirstOrDefault();
        if (string.IsNullOrWhiteSpace(key)) return Failure(401, "missing_read_key", "Send the read key.");
        if (!TryDays(http, out var days, out var failure)) return failure!;
        return ToResult(await handler.HandleAsync(new(key, days, http.Request.Query["kind"].FirstOrDefault() ?? "store",
            http.Request.Query["vendorId"].FirstOrDefault() ?? ""), ct));
    }

    private static async Task<IResult> GetVendorTrafficAsync(HttpContext http,
        IQueryHandler<GetVendorTrafficQuery, Tarantula.Application.Analytics.VendorTrafficReport> handler, CancellationToken cancellationToken)
    {
        var key = http.Request.Headers[LiveEndpoints.ReadKeyHeader].FirstOrDefault();
        if (string.IsNullOrWhiteSpace(key)) return Failure(401, "missing_read_key", "Send the read key.");
        if (!TryDays(http, out var days, out var failure)) return failure!;
        var result = await handler.HandleAsync(new(key, days, http.Request.Query["kind"].FirstOrDefault() ?? "store",
            http.Request.Query["vendorId"].FirstOrDefault() ?? ""), cancellationToken);
        return ToResult(result);
    }

    private static async Task<IResult> GetVendorPerformanceAsync(HttpContext http,
        IQueryHandler<GetVendorPerformanceQuery, VendorPerformanceReport> handler, CancellationToken cancellationToken)
    {
        var key = http.Request.Headers[LiveEndpoints.ReadKeyHeader].FirstOrDefault();
        if (string.IsNullOrWhiteSpace(key))
            return Failure(StatusCodes.Status401Unauthorized, "missing_read_key", "Send the read key in the X-Tarantula-Read-Key header.");
        if (!TryDays(http, out var days, out var failure)) return failure!;
        var result = await handler.HandleAsync(new(key, days, http.Request.Query["kind"].FirstOrDefault()), cancellationToken);
        return ToResult(result);
    }

    private static async Task<IResult> GetGoalAsync(
        HttpContext http,
        IQueryHandler<GetGoalReportQuery, GoalReport> handler,
        CancellationToken cancellationToken)
    {
        var key = http.Request.Headers[LiveEndpoints.ReadKeyHeader].FirstOrDefault();
        if (string.IsNullOrWhiteSpace(key))
            return Failure(StatusCodes.Status401Unauthorized, "missing_read_key", "Send the read key in the X-Tarantula-Read-Key header.");

        if (!TryDays(http, out var days, out var failure)) return failure!;
        var goal = http.Request.Query["goal"].FirstOrDefault() ?? "purchase";
        var result = await handler.HandleAsync(new GetGoalReportQuery(key, days, goal), cancellationToken);
        return ToResult(result);
    }

    private static async Task<IResult> GetEcommerceAsync(
        HttpContext http,
        IQueryHandler<GetEcommerceReportQuery, EcommerceReport> handler,
        CancellationToken cancellationToken)
    {
        var key = http.Request.Headers[LiveEndpoints.ReadKeyHeader].FirstOrDefault();
        if (string.IsNullOrWhiteSpace(key))
            return Failure(StatusCodes.Status401Unauthorized, "missing_read_key", "Send the read key in the X-Tarantula-Read-Key header.");

        if (!TryDays(http, out var days, out var failure)) return failure!;
        var result = await handler.HandleAsync(new GetEcommerceReportQuery(key, days), cancellationToken);
        return ToResult(result);
    }

    private static async Task<IResult> GetAcquisitionAsync(
        HttpContext http,
        IQueryHandler<GetAcquisitionReportQuery, AcquisitionReport> handler,
        CancellationToken cancellationToken)
    {
        var key = http.Request.Headers[LiveEndpoints.ReadKeyHeader].FirstOrDefault();
        if (string.IsNullOrWhiteSpace(key))
            return Failure(StatusCodes.Status401Unauthorized, "missing_read_key", "Send the read key in the X-Tarantula-Read-Key header.");

        if (!TryDays(http, out var days, out var failure)) return failure!;
        var result = await handler.HandleAsync(new GetAcquisitionReportQuery(key, days), cancellationToken);
        return ToResult(result);
    }

    private static async Task<IResult> GetAsync(
        HttpContext http,
        IQueryHandler<GetEventAnalyticsQuery, EventAnalyticsReport> handler,
        CancellationToken cancellationToken)
    {
        var key = http.Request.Headers[LiveEndpoints.ReadKeyHeader].FirstOrDefault();
        if (string.IsNullOrWhiteSpace(key))
            return Failure(StatusCodes.Status401Unauthorized, "missing_read_key", "Send the read key in the X-Tarantula-Read-Key header.");

        if (!TryDays(http, out var days, out var failure)) return failure!;

        var page = http.Request.Query["page"].FirstOrDefault();
        var result = await handler.HandleAsync(new GetEventAnalyticsQuery(key, days, page), cancellationToken);
        return ToResult(result);
    }

    private static bool TryDays(HttpContext http, out int? days, out IResult? failure)
    {
        days = null;
        failure = null;
        if (http.Request.Query.TryGetValue("days", out var raw))
        {
            if (!int.TryParse(raw.ToString(), out var parsed))
            {
                failure = Failure(StatusCodes.Status400BadRequest, "invalid_days", "days must be 7 or 30.");
                return false;
            }
            days = parsed;
        }
        return true;
    }

    private static IResult ToResult<T>(Result<T> result)
    {
        return result.Error is { } error
            ? Failure(error.Kind switch
            {
                ErrorKind.Validation => StatusCodes.Status400BadRequest,
                ErrorKind.Unauthorized => StatusCodes.Status401Unauthorized,
                ErrorKind.Forbidden => StatusCodes.Status403Forbidden,
                ErrorKind.Unavailable => StatusCodes.Status503ServiceUnavailable,
                _ => StatusCodes.Status500InternalServerError
            }, error.Code, error.Message)
            : Results.Json(result.Value!, CollectEndpoints.Json);
    }

    private static IResult Failure(int status, string code, string message) =>
        Results.Json(new ErrorResponse(code, message), CollectEndpoints.Json, statusCode: status);
}
