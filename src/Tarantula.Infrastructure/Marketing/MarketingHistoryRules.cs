namespace Tarantula.Infrastructure.Marketing;
/// <summary>The SQL candidate is not certified lifetime history until explicit operator coverage certification.</summary>
public static class MarketingHistoryRules
{
    public static DateTimeOffset? CertifiedFirstPaidAt(bool historyCoverageVerified, DateTimeOffset? guardedCandidate) =>
        historyCoverageVerified ? guardedCandidate : null;
}
