using Tarantula.Application.Abstractions;
using Tarantula.Application.Common;
using Tarantula.Domain.Events;

namespace Tarantula.Application.Journeys;

public sealed record GetActivityQuery(string ReadKey, int Days, string? Page = null, string? Goal = null);
public sealed record GetRetentionQuery(string ReadKey, int Days);
public sealed record GetVendorTrafficQuery(string ReadKey, int Days, string Vendor);
public sealed record RetentionCohort(DateOnly Day, long Visitors, IReadOnlyList<long?> Returning);
public sealed record RetentionReport(DateOnly Today, IReadOnlyList<int> Offsets, IReadOnlyList<RetentionCohort> Cohorts);

public sealed class GetActivityHandler(IProjectRegistry projects, IActivityReportReader reader, TimeProvider clock)
    : IQueryHandler<GetActivityQuery, ActivityReport>
{
    public async Task<Result<ActivityReport>> HandleAsync(GetActivityQuery query, CancellationToken cancellationToken)
    {
        var project = await projects.FindByReadKeyAsync(query.ReadKey, cancellationToken);
        if (project is null) return BehaviorReportLimits.Unauthorized<ActivityReport>();
        if (query.Days is not (7 or 30) || (query.Page is { } page && !JourneyAnalysis.ValidPageFilter(page))
            || (query.Goal is { } goal && (!EventName.TryCreate(goal, out _) || goal is "$heartbeat" or "$page_engagement")))
            return Result<ActivityReport>.Failure(ErrorKind.Validation, "invalid_activity_filters", "Choose a 7- or 30-day range and a valid page or goal.");

        var until = clock.GetUtcNow();
        var today = ActivityCalendar.DayAt(until);
        var firstDay = today.AddDays(-query.Days);
        var result = await reader.ReadActivityAsync(project.Id, firstDay, today, until, query.Page, query.Goal, cancellationToken);
        var byDay = result.Daily.ToDictionary(row => row.Day, row => row.Counts);
        var zero = new ActivityTotals(0, 0, 0, 0, 0, 0);
        return Result<ActivityReport>.Success(result with
        {
            Daily = Enumerable.Range(0, query.Days + 1).Select(offset =>
            {
                var day = firstDay.AddDays(offset);
                return new ActivityBucket(day, byDay.GetValueOrDefault(day, zero));
            }).ToArray()
        });
    }
}

public sealed class GetVendorTrafficHandler(IProjectRegistry projects, IActivityReportReader reader, TimeProvider clock)
    : IQueryHandler<GetVendorTrafficQuery, VendorTrafficReport>
{
    private static readonly IReadOnlyDictionary<string, string> Prefixes = new Dictionary<string, string>(StringComparer.Ordinal)
    {
        ["store"] = "/store/petshop/", ["clinic"] = "/clinic/center-", ["groomer"] = "/groomer/groomer-",
        ["coach"] = "/coach/center-", ["school"] = "/school/school-", ["pansion"] = "/pansion/pansion-"
    };

    public async Task<Result<VendorTrafficReport>> HandleAsync(GetVendorTrafficQuery query, CancellationToken cancellationToken)
    {
        var project = await projects.FindByReadKeyAsync(query.ReadKey, cancellationToken);
        if (project is null) return BehaviorReportLimits.Unauthorized<VendorTrafficReport>();
        var vendor = query.Vendor.Split(':', 2);
        if (query.Days is not (7 or 30) || vendor.Length != 2 || !Prefixes.TryGetValue(vendor[0], out var prefix)
            || vendor[1].Length is < 1 or > 18 || vendor[1][0] == '0' || !vendor[1].All(char.IsAsciiDigit))
            return Result<VendorTrafficReport>.Failure(ErrorKind.Validation, "invalid_vendor_traffic", "Choose a vendor and a valid range.");

        var until = clock.GetUtcNow();
        var today = ActivityCalendar.DayAt(until);
        var result = await reader.ReadVendorTrafficAsync(project.Id, today.AddDays(-query.Days), today, until,
            query.Vendor, prefix + vendor[1], cancellationToken);
        return Result<VendorTrafficReport>.Success(result);
    }
}

public sealed class GetRetentionHandler(IProjectRegistry projects, IActivityReportReader reader, TimeProvider clock)
    : IQueryHandler<GetRetentionQuery, RetentionReport>
{
    public async Task<Result<RetentionReport>> HandleAsync(GetRetentionQuery query, CancellationToken cancellationToken)
    {
        var project = await projects.FindByReadKeyAsync(query.ReadKey, cancellationToken);
        if (project is null) return BehaviorReportLimits.Unauthorized<RetentionReport>();
        if (query.Days is not (7 or 30))
            return Result<RetentionReport>.Failure(ErrorKind.Validation, "invalid_retention_days", "Days must be 7 or 30.");

        var until = clock.GetUtcNow();
        var today = ActivityCalendar.DayAt(until);
        var firstDay = today.AddDays(-query.Days);
        var rows = await reader.ReadRetentionAsync(project.Id, firstDay, until, cancellationToken);
        int[] offsets = query.Days == 7 ? [0, 1, 2, 3, 5, 7] : [0, 1, 2, 3, 7, 14, 21, 30];
        var byDay = rows.ToDictionary(row => (row.Day, row.Offset), row => row.Visitors);
        var cohorts = Enumerable.Range(0, query.Days + 1).Select(index =>
        {
            var day = firstDay.AddDays(index);
            return new RetentionCohort(day, byDay.GetValueOrDefault((day, 0)),
                offsets.Select<int, long?>(offset => offset > 0 && day.AddDays(offset) >= today
                    ? null : byDay.GetValueOrDefault((day, offset))).ToArray());
        }).ToArray();
        return Result<RetentionReport>.Success(new RetentionReport(today, offsets, cohorts));
    }
}

internal static class ActivityCalendar
{
    private static readonly TimeZoneInfo Tehran =
        TimeZoneInfo.TryFindSystemTimeZoneById("Asia/Tehran", out var local) ? local
        : TimeZoneInfo.TryFindSystemTimeZoneById("Iran Standard Time", out var windows) ? windows
        : TimeZoneInfo.CreateCustomTimeZone("Tehran standard time", TimeSpan.FromMinutes(210), "Tehran", "Tehran");
    public static DateOnly DayAt(DateTimeOffset utc) => DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(utc, Tehran).DateTime);
}
