namespace Tarantula.Application.Abstractions;

public sealed record EcommerceRevenue(string Currency, double? PurchaseValue, double? RefundValue,
    long IncompletePurchaseFacts = 0, long IncompleteRefundFacts = 0)
{
    /// <summary>Browser receipts without a complete amount/unit never become invented zero revenue.</summary>
    public static EcommerceRevenue FromCoverage(string currency, double purchaseSum, double refundSum,
        long incompletePurchases, long incompleteRefunds)
    {
        var knownCurrency = currency.Length == 3 && currency.All(c => c is >= 'A' and <= 'Z');
        return new(currency,
            knownCurrency && incompletePurchases == 0 && double.IsFinite(purchaseSum) && purchaseSum >= 0 ? purchaseSum : null,
            knownCurrency && incompleteRefunds == 0 && double.IsFinite(refundSum) && refundSum >= 0 ? refundSum : null,
            incompletePurchases, incompleteRefunds);
    }
}
public sealed record EcommerceItem(string ItemId, long Units);

public sealed record EcommerceData(
    long ItemViews,
    long CartAdds,
    long Checkouts,
    long Purchases,
    long Refunds,
    long PurchasingSessions,
    IReadOnlyList<EcommerceRevenue> Revenue,
    IReadOnlyList<EcommerceItem> TopItems, long Bookings = 0);

public interface IEcommerceReader
{
    Task<EcommerceData> GetAsync(string projectId, int days, CancellationToken cancellationToken);
}
