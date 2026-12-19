namespace Tarantula.Application.Abstractions;

public sealed record ActivityTotals(long Visitors, long Sessions, long PageViews, long Events, long GoalEvents, long GoalSessions);
public sealed record ActivityBucket(DateOnly Day, ActivityTotals Counts);
public sealed record ActivityCount(string Key, long Count);
public sealed record ActivityReport(
    DateOnly FirstDay, DateOnly Today, ActivityTotals Totals, IReadOnlyList<ActivityBucket> Daily,
    IReadOnlyList<ActivityCount> EventTypes, IReadOnlyList<ActivityCount> Pages);

public sealed record CohortCount(DateOnly Day, int Offset, long Visitors);
public sealed record VendorReferralCount(string Id, long Entries, long Visitors);
public sealed record VendorTrafficReport(
    DateOnly FirstDay, DateOnly Today, long PageViews, long PageVisitors,
    long LinkEntries, long LinkVisitors, IReadOnlyList<VendorReferralCount> Links, bool LinksCapped = false);

public interface IActivityReportReader
{
    Task<ActivityReport> ReadActivityAsync(string projectId, DateOnly firstDay, DateOnly today, DateTimeOffset until,
        string? page, string? goal, CancellationToken cancellationToken);

    Task<IReadOnlyList<CohortCount>> ReadRetentionAsync(string projectId, DateOnly firstDay, DateTimeOffset until,
        CancellationToken cancellationToken);

    Task<VendorTrafficReport> ReadVendorTrafficAsync(string projectId, DateOnly firstDay, DateOnly today, DateTimeOffset until,
        string vendor, string profile, CancellationToken cancellationToken);
}
