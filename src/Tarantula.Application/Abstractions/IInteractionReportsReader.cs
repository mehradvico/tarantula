namespace Tarantula.Application.Abstractions;
public sealed record InteractionCell(int X,int Y,long Count);
public sealed record ScrollDepth(int Depth,long Sessions);
public sealed record InteractionMap(int Days,string Page,string Device,IReadOnlyList<InteractionCell> Cells,IReadOnlyList<ScrollDepth> Scroll,int Columns=20,int Rows=30,string Origin="");
public sealed record ActivitySession(string Id,string FirstAt,string LastAt,long Events);
public sealed record SessionActivity(string At,string Name,string Page,string Id="");
public sealed record InteractionQuery(string? Session=null,string Source="",string Campaign="",string Stage="",int Limit=50,long Snapshot=0,long AfterTime=0,string AfterKey="");
public sealed record FrictionRow(string Page,string Device,long Errors,long RageClicks,long Sessions);
public sealed record FrictionReport(int Days,long Snapshot,IReadOnlyList<FrictionRow> Rows,string? NextCursor);
public sealed record BehavioralSegment(int Days,long Snapshot,long Visitors,long EligibleVisitors,string Definition,long TotalSessions=0,long EligibleSessions=0);
public sealed record ActivityReport(int Days,IReadOnlyList<ActivitySession> Sessions,IReadOnlyList<SessionActivity> Events,bool Truncated,string? NextCursor=null,long Total=0,long Snapshot=0);
public interface IInteractionReportsReader
{
 Task<InteractionMap> MapAsync(string project,int days,string page,string device,CancellationToken ct,bool fine=false,string origin="");
 Task<ActivityReport> SessionsAsync(string project,int days,InteractionQuery query,CancellationToken ct);
 Task<FrictionReport> FrictionAsync(string project,int days,InteractionQuery query,CancellationToken ct);
 Task<BehavioralSegment> SegmentAsync(string project,int days,long snapshot,CancellationToken ct);
}
