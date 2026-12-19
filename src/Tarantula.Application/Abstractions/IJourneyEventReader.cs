namespace Tarantula.Application.Abstractions;

public sealed record JourneyEvent(
    string SessionId, string AnonymousId, string Name, string? Url, DateTimeOffset OccurredAt, string? Country = null,
    CampaignTouch? Campaign = null, InteractionGeometry? Geometry = null, string? ExperimentVariant = null,
    DateTimeOffset? SessionLastActivity = null);

public sealed record CampaignTouch(string Source, string Medium, string Campaign);
public sealed record InteractionGeometry(double? X, double? Y, double? PageWidth, double? PageHeight, double? ViewportWidth, double? Depth);
public sealed record ExperimentEventFilter(string Key, long Version, string Goal);

public interface IJourneyEventReader
{
    /// <summary>Rows ordered by session, anonymous ID, and occurrence time. Read up to limit rows.</summary>
    IAsyncEnumerable<JourneyEvent> ReadAsync(
        string projectId, DateTimeOffset from, DateTimeOffset until, int limit, CancellationToken cancellationToken,
        bool includeGeometry = false, ExperimentEventFilter? experiment = null);

    /// <summary>Rows for flow analysis. Readers may omit irrelevant rows if they preserve the last activity per session.</summary>
    IAsyncEnumerable<JourneyEvent> ReadFlowAsync(
        string projectId, DateTimeOffset from, DateTimeOffset until, int limit, CancellationToken cancellationToken) =>
        ReadAsync(projectId, from, until, limit, cancellationToken);

    /// <summary>Rows that affect conversion and attribution, with the original session activity and country when projected.</summary>
    IAsyncEnumerable<JourneyEvent> ReadProductAsync(
        string projectId, DateTimeOffset from, DateTimeOffset until, int limit, CancellationToken cancellationToken) =>
        ReadAsync(projectId, from, until, limit, cancellationToken);
}
