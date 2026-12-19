using Tarantula.Application.Abstractions;
using System.Data.Common;
using Tarantula.Application.Business;
using Tarantula.Application.Common;
using Tarantula.Ingest.Api.Contracts;

namespace Tarantula.Ingest.Api.Endpoints;

/// <summary>
/// Read-only business reports. Free-text registration answers require the Pastil project's secret read key.
/// </summary>
internal static class BusinessEndpoints
{
    public static IEndpointRouteBuilder MapBusiness(this IEndpointRouteBuilder app)
    {
        app.MapGet("/v1/business/overview", OverviewAsync).RequireCors(Program.ReadCorsPolicy).RequireRateLimiting(Program.ReadRateLimitPolicy);
        app.MapGet("/v1/business/sales", SalesAsync).RequireCors(Program.ReadCorsPolicy).RequireRateLimiting(Program.ReadRateLimitPolicy);
        app.MapGet("/v1/business/users", UsersAsync).RequireCors(Program.ReadCorsPolicy).RequireRateLimiting(Program.ReadRateLimitPolicy);
        app.MapGet("/v1/business/registration-other-responses", OtherResponsesAsync).RequireCors(Program.ReadCorsPolicy).RequireRateLimiting(Program.ReadRateLimitPolicy);
        app.MapGet("/v1/business/vendors", VendorsAsync).RequireCors(Program.ReadCorsPolicy).RequireRateLimiting(Program.ReadRateLimitPolicy);
        app.MapGet("/v1/business/status", StatusAsync).RequireCors(Program.ReadCorsPolicy).RequireRateLimiting(Program.ReadRateLimitPolicy);
        app.MapGet("/v1/business/sql", SqlAsync).RequireCors(Program.ReadCorsPolicy).RequireRateLimiting(Program.ReadRateLimitPolicy);
        return app;
    }

    private static Task<IResult> OverviewAsync(HttpContext http, IQueryHandler<GetBusinessOverviewQuery, BusinessOverview> handler, CancellationToken ct) =>
        RunAsync(http, key => new GetBusinessOverviewQuery(key), handler, r => r, ct);

    private static Task<IResult> UsersAsync(HttpContext http, IQueryHandler<GetUsersReportQuery, UsersReport> handler, CancellationToken ct) =>
        RunAsync(http, key => new GetUsersReportQuery(key), handler, r => r, ct);

    private static Task<IResult> SalesAsync(HttpContext http, IQueryHandler<GetSalesReportQuery, SalesReport> handler, CancellationToken ct) =>
        RunAsync(http, key => new GetSalesReportQuery(key), handler, r => r, ct);

    private static Task<IResult> StatusAsync(HttpContext http, IQueryHandler<GetBusinessConnectionQuery, BusinessConnectionStatus> handler, CancellationToken ct) =>
        RunAsync(http, key => new GetBusinessConnectionQuery(key), handler, r => r, ct);

    private static Task<IResult> SqlAsync(HttpContext http, IQueryHandler<RunBusinessSqlQuery, BusinessSqlResult> handler, CancellationToken ct)
    {
        BusinessSqlPreset? preset = http.Request.Query["report"].ToString() switch
        {
            "vendors-by-city" => BusinessSqlPreset.VendorsByCity,
            "paid-orders-by-day" => BusinessSqlPreset.PaidOrdersByDay,
            _ => null
        };
        var days = 30;
        if (preset is null || (http.Request.Query.TryGetValue("days", out var raw) && !int.TryParse(raw.ToString(), out days)))
            return Task.FromResult(Failure(StatusCodes.Status400BadRequest, "invalid_sql_preset", "Choose a prepared SQL report."));

        return RunAsync(http, key => new RunBusinessSqlQuery(key, preset.Value, days), handler, r => r, ct);
    }

    private static async Task<IResult> OtherResponsesAsync(HttpContext http, long? before, IProjectRegistry projects,
        IRegistrationOtherResponseReader reader, CancellationToken ct)
    {
        http.Response.Headers.CacheControl = "no-store";
        var key = http.Request.Headers[LiveEndpoints.ReadKeyHeader].FirstOrDefault();
        if (string.IsNullOrWhiteSpace(key) || await projects.FindByReadKeyAsync(key, ct) is not { } project)
            return Failure(401, "unknown_read_key", "A valid read key is required.");
        if (project.Id != "pastil")
            return Failure(403, "project_not_connected", "This report belongs to Pastil.");
        if (before is <= 0)
            return Failure(400, "invalid_cursor", "The page cursor must be positive.");
        if (!reader.IsConnected)
            return Failure(503, "business_not_connected", "The business database is unavailable.");

        try
        {
            return Results.Json(await reader.ReadOtherResponsesAsync(before, ct));
        }
        catch (System.Data.Common.DbException)
        {
            return Failure(503, "registration_responses_unavailable", "The registration responses view is unavailable.");
        }
    }

    private static async Task<IResult> VendorsAsync(HttpContext http, IQueryHandler<GetVendorsReportQuery, VendorsReport> handler, CancellationToken ct)
    {
        VendorKind? kind = null;
        if (http.Request.Query.TryGetValue("kind", out var raw) && !string.IsNullOrEmpty(raw))
        {
            if (!Enum.TryParse<VendorKind>(raw.ToString(), ignoreCase: true, out var parsed) || !Enum.IsDefined(parsed))
            {
                return Failure(StatusCodes.Status400BadRequest, "invalid_kind", "kind must be one of: store, clinic, groomer, coach, pansion, school.");
            }

            kind = parsed;
        }

        return await RunAsync(http, key => new GetVendorsReportQuery(key, kind), handler, r => r, ct);
    }

    private static async Task<IResult> RunAsync<TQuery, TResult>(
        HttpContext http,
        Func<string, TQuery> makeQuery,
        IQueryHandler<TQuery, TResult> handler,
        Func<TResult, object> shape,
        CancellationToken cancellationToken)
    {
        var key = http.Request.Headers[LiveEndpoints.ReadKeyHeader].FirstOrDefault() ?? http.Request.Query[LiveEndpoints.ReadKeyQuery].FirstOrDefault();
        if (string.IsNullOrWhiteSpace(key))
        {
            return Failure(StatusCodes.Status401Unauthorized, "missing_read_key", "Send the read key in the X-Tarantula-Read-Key header.");
        }

        http.Response.Headers.CacheControl = "no-store";
        Result<TResult> result;
        try
        {
            result = await handler.HandleAsync(makeQuery(key), cancellationToken);
        }
        catch (Exception ex) when (ex is DbException or TimeoutException)
        {
            http.RequestServices.GetRequiredService<ILoggerFactory>().CreateLogger("BusinessEndpoints")
                .LogWarning(ex, "Could not read the business source");
            return Failure(StatusCodes.Status503ServiceUnavailable, "business_read_failed", "The read-only business source could not be queried.");
        }
        return result.Error is { } error
            ? Failure(error.Kind switch
            {
                ErrorKind.Validation => StatusCodes.Status400BadRequest,
                ErrorKind.Unauthorized => StatusCodes.Status401Unauthorized,
                ErrorKind.Forbidden => StatusCodes.Status403Forbidden,
                ErrorKind.Unavailable => StatusCodes.Status503ServiceUnavailable,
                _ => StatusCodes.Status500InternalServerError
            }, error.Code, error.Message)
            : Results.Json(shape(result.Value!), CollectEndpoints.Json);
    }

    private static IResult Failure(int status, string code, string message) =>
        Results.Json(new ErrorResponse(code, message), CollectEndpoints.Json, statusCode: status);
}
