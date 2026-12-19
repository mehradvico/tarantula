using Tarantula.Infrastructure.Marketing;
namespace Tarantula.Infrastructure.Tests;
public sealed class MarketingHistoryRulesTests
{
    [Fact] public void Observed_history_is_not_misrepresented_as_certified_customer_first_purchase()
    {
        var observed=DateTimeOffset.Parse("2026-01-01T00:00:00Z");
        Assert.Null(MarketingHistoryRules.CertifiedFirstPaidAt(false,observed));
        Assert.Equal(observed,MarketingHistoryRules.CertifiedFirstPaidAt(true,observed));
        Assert.Null(MarketingHistoryRules.CertifiedFirstPaidAt(true,null));
    }
}
