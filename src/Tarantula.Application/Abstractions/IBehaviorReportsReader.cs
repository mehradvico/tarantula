namespace Tarantula.Application.Abstractions;

public sealed record FunnelStep(string EventName, long Sessions, long DropOff, double RateFromStart);
public sealed record FunnelData(int WindowMinutes, long StartedSessions, long CompletedSessions, IReadOnlyList<FunnelStep> Steps);
public sealed record PageTransition(string From, string To, long Traversals, long Sessions);
public sealed record PageExit(string Page, long Sessions);
public sealed record PathData(long Sessions, IReadOnlyList<PageTransition> Transitions, IReadOnlyList<PageExit> Exits);
public sealed record RetentionCell(int Offset, long EligibleVisitors, long ReturningVisitors, double? Rate);
public sealed record RetentionCohort(string Day, long Visitors, IReadOnlyList<RetentionCell> Cells);
public sealed record RetentionData(IReadOnlyList<int> Offsets, IReadOnlyList<RetentionCohort> Cohorts);
public sealed record AudienceData(string Match, int Minimum, long Visitors, long AllVisitors);

public interface IBehaviorReportsReader
{
    Task<FunnelData> FunnelAsync(string project, int days, IReadOnlyList<string> events, int windowMinutes, CancellationToken ct);
    Task<PathData> PathsAsync(string project, int days, CancellationToken ct);
    Task<RetentionData> RetentionAsync(string project, int days, CancellationToken ct);
    Task<AudienceData> AudienceAsync(string project, int days, IReadOnlyList<string> events, string match, int minimum, CancellationToken ct);
}
