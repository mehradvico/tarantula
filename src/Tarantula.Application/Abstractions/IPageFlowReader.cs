namespace Tarantula.Application.Abstractions;
public sealed record FlowStartPage(string Page,long Visits,long Users);
public sealed record FlowBranch(string Kind,string? Page,long Visits);
public sealed record PageFlowStats(long Visits,long Users,long TimedVisits,long UncertainTimingVisits,double? AverageActiveSeconds,double? MedianActiveSeconds);
public sealed record PageFlowReport(int Days,string SnapshotAt,IReadOnlyList<string> Trail,IReadOnlyList<FlowStartPage> Pages,PageFlowStats Stats,IReadOnlyList<FlowBranch> Incoming,IReadOnlyList<FlowBranch> Outgoing);
public interface IPageFlowReader
{
    Task<PageFlowReport> GetAsync(string project,int days,IReadOnlyList<string> trail,DateTimeOffset snapshot,CancellationToken ct);
}
