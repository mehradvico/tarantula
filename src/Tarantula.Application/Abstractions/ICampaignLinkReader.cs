namespace Tarantula.Application.Abstractions;

public sealed record CampaignLinkSessions(string CampaignId, string Source, string Medium,
    string Campaign, string Content, long Sessions);
public sealed record CampaignLinkData(IReadOnlyList<CampaignLinkSessions> Links, bool Truncated);
public interface ICampaignLinkReader
{
    Task<CampaignLinkData> ReadAsync(string projectId, DateTimeOffset start, DateTimeOffset end,
        CancellationToken cancellationToken);
}
