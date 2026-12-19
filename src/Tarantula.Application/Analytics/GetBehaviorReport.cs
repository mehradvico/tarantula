using System.Text.RegularExpressions;
using Tarantula.Application.Abstractions;
using Tarantula.Application.Common;

namespace Tarantula.Application.Analytics;

public sealed record GetBehaviorReportQuery(string ReadKey, int? Days, string Kind, IReadOnlyList<string>? Events = null,
    int WindowMinutes = 60, string Match = "all", int Minimum = 1);
public sealed record BehaviorReport(int Days, string Kind, FunnelData? Funnel = null, PathData? Paths = null,
    RetentionData? Retention = null, AudienceData? Audience = null);

public sealed partial class GetBehaviorReportHandler(IProjectRegistry projects, IBehaviorReportsReader reader)
    : IQueryHandler<GetBehaviorReportQuery, BehaviorReport>
{
    [GeneratedRegex(@"^\$?[A-Za-z][A-Za-z0-9_.:-]*$", RegexOptions.CultureInvariant)]
    private static partial Regex EventName();

    public async Task<Result<BehaviorReport>> HandleAsync(GetBehaviorReportQuery query, CancellationToken ct)
    {
        var project = await projects.FindByReadKeyAsync(query.ReadKey, ct);
        if (project is null) return Result<BehaviorReport>.Failure(ErrorKind.Unauthorized, "unknown_read_key", "Unknown read key.");
        var days = query.Days ?? 7;
        if (days is not (7 or 30)) return Invalid("invalid_days", "days must be 7 or 30.");
        if (query.Kind is not ("funnel" or "paths" or "retention" or "audience")) return Invalid("invalid_report", "Unknown report.");
        var names = query.Events ?? [];
        if (query.Kind is "funnel" or "audience")
        {
            var min = query.Kind == "funnel" ? 2 : 1;
            if (names.Count < min || names.Count > 6 || names.Any(name => string.IsNullOrEmpty(name) || name.Length > 64
                || !EventName().IsMatch(name) || name is "$heartbeat" or "$page_engagement"))
                return Invalid("invalid_events", $"Select {min} to 6 event names; internal activity events are excluded.");
        }
        if (query.Kind == "funnel" && query.WindowMinutes is < 1 or > 1440)
            return Invalid("invalid_window", "windowMinutes must be 1 to 1440.");
        if (query.Kind == "audience" && (query.Match is not ("all" or "any") || query.Minimum is < 1 or > 100))
            return Invalid("invalid_audience", "match must be all or any; minimum must be 1 to 100.");
        var result = query.Kind switch
        {
            "funnel" => new BehaviorReport(days, query.Kind, Funnel: await reader.FunnelAsync(project.Id, days, names, query.WindowMinutes, ct)),
            "paths" => new BehaviorReport(days, query.Kind, Paths: await reader.PathsAsync(project.Id, days, ct)),
            "retention" => new BehaviorReport(days, query.Kind, Retention: await reader.RetentionAsync(project.Id, days, ct)),
            _ => new BehaviorReport(days, query.Kind, Audience: await reader.AudienceAsync(project.Id, days, names.Distinct().ToArray(), query.Match, query.Minimum, ct)),
        };
        return Result<BehaviorReport>.Success(result);
    }

    private static Result<BehaviorReport> Invalid(string code, string message) => Result<BehaviorReport>.Failure(ErrorKind.Validation, code, message);
}
