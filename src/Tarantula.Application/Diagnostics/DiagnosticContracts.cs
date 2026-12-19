using Tarantula.Domain.Events;
namespace Tarantula.Application.Diagnostics;
public sealed record DiagnosticSpec(string Kind,int Days,string? Version);
public sealed record DiagnosticErrorGroup(string Type,string Script,int Line,int Column,string Version,long Events,long Users,DateTimeOffset FirstSeen,DateTimeOffset LastSeen);
public sealed record DiagnosticMetricGroup(string Metric,string Unit,string Version,long Samples,long Users,double P50,double P95,double Minimum,double Maximum);
public sealed record DiagnosticsData(bool Available,long Events,long Users,IReadOnlyList<DiagnosticErrorGroup> Errors,IReadOnlyList<DiagnosticMetricGroup> Metrics,bool Truncated);
public sealed record DiagnosticsReport(string Kind,int Days,string? Version,long Events,long Users,IReadOnlyList<DiagnosticErrorGroup> Errors,IReadOnlyList<DiagnosticMetricGroup> Metrics,bool Truncated,DateTimeOffset GeneratedAt);
public interface IDiagnosticsReader {Task<DiagnosticsData> ReadAsync(string project,DiagnosticSpec spec,DateTimeOffset at,CancellationToken cancellationToken);}
public static class DiagnosticRules
{
    public static bool Valid(DiagnosticSpec? spec)=>spec is not null&&spec.Kind is "errors" or "performance"&&spec.Days is 7 or 30&&(spec.Version is null||spec.Version==DiagnosticSanitizer.Version(spec.Version));
}
