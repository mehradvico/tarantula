using System.Data.Common;
using Tarantula.Application.Abstractions;
using Tarantula.Application.Common;
using Tarantula.Application.Journeys;
using Tarantula.Ingest.Api.Contracts;

namespace Tarantula.Ingest.Api.Endpoints;

internal static class JourneyEndpoints
{
    public static void MapJourney(this IEndpointRouteBuilder app)
    {
        app.MapGet("/v1/journey", ReportAsync)
            .RequireCors(Program.ReadCorsPolicy)
            .RequireRateLimiting(Program.ReadRateLimitPolicy);
        app.MapGet("/v1/product-analytics", ProductAsync)
            .RequireCors(Program.ReadCorsPolicy)
            .RequireRateLimiting(Program.ReadRateLimitPolicy);
        app.MapGet("/v1/behavior/sessions", SessionsAsync)
            .RequireCors(Program.ReadCorsPolicy).RequireRateLimiting(Program.ReadRateLimitPolicy);
        app.MapGet("/v1/behavior/heatmap", HeatmapAsync)
            .RequireCors(Program.ReadCorsPolicy).RequireRateLimiting(Program.ReadRateLimitPolicy);
        app.MapGet("/v1/behavior/funnel", FunnelAsync)
            .RequireCors(Program.ReadCorsPolicy).RequireRateLimiting(Program.ReadRateLimitPolicy);
        app.MapGet("/v1/growth/experiments/results", ExperimentResultsAsync)
            .RequireCors(Program.ReadCorsPolicy).RequireRateLimiting(Program.ReadRateLimitPolicy);
        app.MapGet("/v1/behavior/events", ActivityAsync)
            .RequireCors(Program.ReadCorsPolicy).RequireRateLimiting(Program.ReadRateLimitPolicy);
        app.MapGet("/v1/behavior/retention", RetentionAsync)
            .RequireCors(Program.ReadCorsPolicy).RequireRateLimiting(Program.ReadRateLimitPolicy);
        app.MapGet("/v1/behavior/vendor-traffic", VendorTrafficAsync)
            .RequireCors(Program.ReadCorsPolicy).RequireRateLimiting(Program.ReadRateLimitPolicy);
    }

    private static Task<IResult> ActivityAsync(HttpContext http, IQueryHandler<GetActivityQuery, ActivityReport> handler,
        ILoggerFactory logs, CancellationToken ct) => RunAsync(http, (key, _) => handler.HandleAsync(
        new GetActivityQuery(key, Days(http), http.Request.Query["page"].FirstOrDefault(), http.Request.Query["goal"].FirstOrDefault()), ct),
        logs, ct);

    private static Task<IResult> RetentionAsync(HttpContext http, IQueryHandler<GetRetentionQuery, RetentionReport> handler,
        ILoggerFactory logs, CancellationToken ct) => RunAsync(http, (key, _) => handler.HandleAsync(new GetRetentionQuery(key, Days(http)), ct), logs, ct);

    private static int Days(HttpContext http) => !http.Request.Query.TryGetValue("days", out var value) ? 7
        : int.TryParse(value, out var days) ? days : 0;

    private static Task<IResult> VendorTrafficAsync(HttpContext http, IQueryHandler<GetVendorTrafficQuery, VendorTrafficReport> handler,
        ILoggerFactory logs, CancellationToken ct) => RunAsync(http, (key, _) => handler.HandleAsync(
        new GetVendorTrafficQuery(key, Days(http), http.Request.Query["vendor"].ToString()), ct), logs, ct);

    private static async Task<IResult> ReportAsync(
        HttpContext http, IQueryHandler<GetJourneyQuery, JourneyReport> handler, ILoggerFactory loggerFactory,
        CancellationToken cancellationToken) =>
        await RunAsync(http, (key, hours) => handler.HandleAsync(new GetJourneyQuery(key, hours, http.Request.Query["start"].FirstOrDefault()), cancellationToken),
            loggerFactory, cancellationToken);

    private static async Task<IResult> ProductAsync(
        HttpContext http, IQueryHandler<GetProductAnalyticsQuery, ProductAnalytics> handler, ILoggerFactory loggerFactory,
        CancellationToken cancellationToken) =>
        await RunAsync(http, (key, hours) => handler.HandleAsync(new GetProductAnalyticsQuery(key, hours), cancellationToken),
            loggerFactory, cancellationToken);

    private static Task<IResult> SessionsAsync(HttpContext http, IQueryHandler<GetSessionReplayQuery, SessionReplayReport> handler,
        ILoggerFactory loggerFactory, CancellationToken ct) => RunAsync(http,
        (key, hours) => handler.HandleAsync(new GetSessionReplayQuery(key, hours), ct), loggerFactory, ct);

    private static Task<IResult> HeatmapAsync(HttpContext http, IQueryHandler<GetHeatmapQuery, HeatmapReport> handler,
        ILoggerFactory loggerFactory, CancellationToken ct) => RunAsync(http, (key, hours) => handler.HandleAsync(new GetHeatmapQuery(
        key, hours, http.Request.Query["page"].FirstOrDefault(), http.Request.Query["device"].FirstOrDefault() ?? "all"), ct), loggerFactory, ct);

    private static Task<IResult> FunnelAsync(HttpContext http, IQueryHandler<GetFunnelQuery, FunnelReport> handler,
        ILoggerFactory loggerFactory, CancellationToken ct)
    {
        var minutes = 60;
        if (http.Request.Query.TryGetValue("minutes", out var raw)) int.TryParse(raw.ToString(), out minutes);
        var stages = http.Request.Query["stages"].FirstOrDefault()?.Split(',');
        return RunAsync(http, (key, hours) => handler.HandleAsync(new GetFunnelQuery(key, hours, minutes, stages), ct), loggerFactory, ct);
    }

    private static Task<IResult> ExperimentResultsAsync(HttpContext http, IQueryHandler<GetExperimentResultsQuery, ExperimentResults> handler,
        ILoggerFactory loggerFactory, CancellationToken ct)
    {
        var query = http.Request.Query;
        DateTimeOffset? endsAt = null;
        if (query.TryGetValue("endsAt", out var rawEnd) && DateTimeOffset.TryParse(rawEnd, out var end)) endsAt = end;
        return RunAsync(http, (key, _) =>
        {
            if (!long.TryParse(query["version"], out var version) || !int.TryParse(query["windowHours"], out var windowHours)
                || !DateTimeOffset.TryParse(query["publishedAt"], out var publishedAt) || (query.ContainsKey("endsAt") && endsAt is null))
                return Task.FromResult(Result<ExperimentResults>.Failure(ErrorKind.Validation, "invalid_experiment", "Invalid experiment parameters."));
            return handler.HandleAsync(new GetExperimentResultsQuery(
                key, query["key"].ToString(), version, query["goal"].ToString(), query["variants"].ToString().Split(','),
                publishedAt, endsAt, windowHours), ct);
        }, loggerFactory, ct);
    }

    private static async Task<IResult> RunAsync<T>(
        HttpContext http, Func<string, int, Task<Result<T>>> load, ILoggerFactory loggerFactory,
        CancellationToken cancellationToken)
    {
        http.Response.Headers.CacheControl = "no-store";
        var key = http.Request.Headers[LiveEndpoints.ReadKeyHeader].FirstOrDefault();
        if (string.IsNullOrWhiteSpace(key))
        {
            return Failure(StatusCodes.Status401Unauthorized, "missing_read_key", "Send the X-Tarantula-Read-Key header.");
        }

        var hours = 24;
        if (http.Request.Query.TryGetValue("hours", out var raw) && !int.TryParse(raw.ToString(), out hours))
        {
            return Failure(StatusCodes.Status400BadRequest, "invalid_hours", "Hours must be a whole number.");
        }

        try
        {
            var result = await load(key, hours);
            return result.Error is { } error
                ? Failure(error.Kind switch
                {
                    ErrorKind.Unauthorized => StatusCodes.Status401Unauthorized,
                    ErrorKind.Validation => StatusCodes.Status400BadRequest,
                    ErrorKind.TooLarge => StatusCodes.Status422UnprocessableEntity,
                    _ => StatusCodes.Status500InternalServerError
                }, error.Code, error.Message)
                : Results.Json(result.Value, CollectEndpoints.Json);
        }
        catch (Exception exception) when (exception is DbException or HttpRequestException or TimeoutException
            || exception is OperationCanceledException && !cancellationToken.IsCancellationRequested)
        {
            var requestId = http.TraceIdentifier;
            http.Response.Headers["X-Tarantula-Request-Id"] = requestId;
            loggerFactory.CreateLogger("Journey").LogWarning(exception,
                "Analytics source unavailable for {Path}, request {RequestId}", http.Request.Path, requestId);
            return exception is TimeoutException or OperationCanceledException
                ? Failure(StatusCodes.Status503ServiceUnavailable, "journey_read_timeout", "Analytics query timed out.")
                : Failure(StatusCodes.Status503ServiceUnavailable, "journey_unavailable", "Analytics data source unavailable.");
        }
    }

    private static IResult Failure(int status, string code, string message) =>
        Results.Json(new ErrorResponse(code, message), CollectEndpoints.Json, statusCode: status);
}
