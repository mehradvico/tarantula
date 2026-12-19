using System.Globalization;
using Tarantula.Application.Abstractions;

namespace Tarantula.Ingest.Api.Endpoints;

public static class CampaignLinkEndpoints
{
    private static readonly SemaphoreSlim Reads = new(2, 2);
    public static IEndpointRouteBuilder MapCampaignLinks(this IEndpointRouteBuilder app)
    {
        app.MapGet("/v1/analytics/marketing/campaign-links", ReadAsync)
            .RequireCors(Program.ReadCorsPolicy).RequireRateLimiting(Program.ReadRateLimitPolicy);
        return app;
    }
    private static async Task<IResult> ReadAsync(HttpContext http, IProjectRegistry projects,
        ICampaignLinkReader reader, TimeProvider time, CancellationToken ct)
    {
        http.Response.Headers.CacheControl = "no-store";
        var key = http.Request.Headers[LiveEndpoints.ReadKeyHeader].FirstOrDefault();
        if (string.IsNullOrWhiteSpace(key)) return Results.Json(new { error = "missing_read_key" }, statusCode: 401);
        var project = await projects.FindByReadKeyAsync(key, ct);
        if (project is null) return Results.Json(new { error = "unknown_read_key" }, statusCode: 401);
        if (project.Id != "pastil") return Results.Json(new { error = "project_not_connected" }, statusCode: 403);
        if (!DateOnly.TryParseExact(http.Request.Query["from"].FirstOrDefault(), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var from)
            || !DateOnly.TryParseExact(http.Request.Query["to"].FirstOrDefault(), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var to)
            || from == DateOnly.MinValue || to == DateOnly.MaxValue || to < from || to.DayNumber - from.DayNumber >= 366)
            return Results.Json(new { error = "invalid_date_range" }, statusCode: 400);
        if (!await Reads.WaitAsync(0, ct)) return Results.StatusCode(429);
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(ct);
        deadline.CancelAfter(TimeSpan.FromSeconds(40));
        try
        {
            var zone = TimeZoneInfo.FindSystemTimeZoneById("Asia/Tehran");
            var start = new DateTimeOffset(TimeZoneInfo.ConvertTimeToUtc(from.ToDateTime(TimeOnly.MinValue), zone));
            var end = new DateTimeOffset(TimeZoneInfo.ConvertTimeToUtc(to.AddDays(1).ToDateTime(TimeOnly.MinValue), zone));
            var data = await reader.ReadAsync(project.Id, start, end, deadline.Token);
            return Results.Json(new { from = from.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                to = to.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture), generatedAt = time.GetUtcNow(),
                truncated = data.Truncated, links = data.Links });
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested) { throw; }
        catch { return Results.Json(new { error = "campaign_source_unavailable" }, statusCode: 503); }
        finally { Reads.Release(); }
    }
}
