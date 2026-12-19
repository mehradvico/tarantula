using System.Globalization;
using Tarantula.Application.Abstractions;
using Tarantula.Application.Common;
using Tarantula.Domain.Events;

namespace Tarantula.Application.Analytics;

public sealed record GetGoalReportQuery(string ReadKey, int? Days, string EventName);

public sealed record GoalReport(
    int Days,
    string EventName,
    long Sessions,
    long Conversions,
    long ConvertingSessions,
    double ConversionRate,
    IReadOnlyList<GoalDay> Daily);

public sealed class GetGoalReportHandler(
    IProjectRegistry projects,
    IGoalReader reader,
    TimeProvider clock) : IQueryHandler<GetGoalReportQuery, GoalReport>
{
    public async Task<Result<GoalReport>> HandleAsync(GetGoalReportQuery query, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(query);
        var project = await projects.FindByReadKeyAsync(query.ReadKey, cancellationToken);
        if (project is null)
            return Result<GoalReport>.Failure(ErrorKind.Unauthorized, "unknown_read_key", "Unknown read key.");

        var days = query.Days ?? 7;
        if (days is not (7 or 30))
            return Result<GoalReport>.Failure(ErrorKind.Validation, "invalid_days", "days must be 7 or 30.");
        if (!EventName.TryCreate(query.EventName, out var name) || name.Value is "$heartbeat" or "$page_engagement")
            return Result<GoalReport>.Failure(ErrorKind.Validation, "invalid_goal", "goal must be a valid non-internal event name.");

        var data = await reader.GetAsync(project.Id, days, name.Value, cancellationToken);
        var byDay = data.Daily.ToDictionary(item => item.Day);
        var today = TimeZoneInfo.ConvertTime(clock.GetUtcNow(), TimeZoneInfo.FindSystemTimeZoneById("Asia/Tehran")).Date;
        var daily = Enumerable.Range(0, days + 1)
            .Select(offset => today.AddDays(offset - days).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture))
            .Select(day => byDay.GetValueOrDefault(day) ?? new GoalDay(day, 0, 0))
            .ToList();

        return Result<GoalReport>.Success(new GoalReport(
            days, name.Value, data.Sessions, data.Conversions, data.ConvertingSessions,
            data.Sessions == 0 ? 0 : (double)data.ConvertingSessions / data.Sessions, daily));
    }
}
