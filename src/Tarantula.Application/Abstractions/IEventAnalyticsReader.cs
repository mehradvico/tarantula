namespace Tarantula.Application.Abstractions;

public sealed record AnalyticsDay(string Day, long Users, long Sessions, long PageViews, long Events);
public sealed record AnalyticsPage(string Path, long PageViews, long Users);
public sealed record AnalyticsEvent(string Name, long Count);

public sealed record EventAnalyticsData(
    long Users,
    long Sessions,
    long PageViews,
    long Events,
    IReadOnlyList<AnalyticsDay> Daily,
    IReadOnlyList<AnalyticsPage> TopPages,
    IReadOnlyList<AnalyticsEvent> EventTypes);

public interface IEventAnalyticsReader
{
    Task<EventAnalyticsData> GetAsync(string projectId, int days, string? page, CancellationToken cancellationToken);
}
