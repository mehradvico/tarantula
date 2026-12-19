namespace Tarantula.Application.Abstractions;

public sealed record VendorTrafficDay(string Day, long PageViews, long Visitors, long Sessions);
public sealed record VendorReferralLink(string LinkId, long Entries, long Visitors, long Sessions);
public sealed record VendorTrafficData(long PageViews, long Visitors, long Sessions,
    long ReferralEntries, long ReferralVisitors, long ReferralSessions,
    IReadOnlyList<VendorTrafficDay> Daily, IReadOnlyList<VendorReferralLink> Links, bool LinksTruncated = false);

public interface IVendorTrafficReader
{
    Task<VendorTrafficData> GetAsync(string projectId, int days, string reference, string pagePattern, CancellationToken cancellationToken);
}
