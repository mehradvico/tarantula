using System.Globalization;
using Tarantula.Application.Abstractions;
using Tarantula.Application.Common;

namespace Tarantula.Application.Analytics;

public sealed record GetEventAnalyticsQuery(string ReadKey, int? Days, string? Page);

public sealed record EventAnalyticsReport(
    int Days,
    string? Page,
    long Users,
    long Sessions,
    long PageViews,
    long Events,
    IReadOnlyList<AnalyticsDay> Daily,
    IReadOnlyList<AnalyticsPage> TopPages,
    IReadOnlyList<AnalyticsEvent> EventTypes);

public sealed class GetEventAnalyticsHandler(
    IProjectRegistry projects,
    IEventAnalyticsReader reader,
    TimeProvider clock) : IQueryHandler<GetEventAnalyticsQuery, EventAnalyticsReport>
{
    public async Task<Result<EventAnalyticsReport>> HandleAsync(GetEventAnalyticsQuery query, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(query);

        var project = await projects.FindByReadKeyAsync(query.ReadKey, cancellationToken);
        if (project is null)
            return Result<EventAnalyticsReport>.Failure(ErrorKind.Unauthorized, "unknown_read_key", "Unknown read key.");

        var days = query.Days ?? 7;
        if (days is not (7 or 30))
            return Result<EventAnalyticsReport>.Failure(ErrorKind.Validation, "invalid_days", "days must be 7 or 30.");

        var page = string.IsNullOrEmpty(query.Page) ? null : query.Page;
        if (page is not null && (page.Length > 512 || !page.StartsWith('/') || page.Contains('?') || page.Contains('#')))
            return Result<EventAnalyticsReport>.Failure(ErrorKind.Validation, "invalid_page", "page must be a path without a query or fragment.");

        var data = await reader.GetAsync(project.Id, days, page, cancellationToken);
        var byDay = data.Daily.ToDictionary(item => item.Day);
        var localToday = TimeZoneInfo.ConvertTime(clock.GetUtcNow(), TimeZoneInfo.FindSystemTimeZoneById("Asia/Tehran")).Date;
        // A rolling N*24-hour window crosses N+1 local dates, with partial days at both ends.
        var daily = Enumerable.Range(0, days + 1)
            .Select(offset => localToday.AddDays(offset - days).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture))
            .Select(day => byDay.GetValueOrDefault(day) ?? new AnalyticsDay(day, 0, 0, 0, 0))
            .ToList();

        return Result<EventAnalyticsReport>.Success(new EventAnalyticsReport(
            days, page, data.Users, data.Sessions, data.PageViews, data.Events,
            daily, data.TopPages, data.EventTypes));
    }
}
