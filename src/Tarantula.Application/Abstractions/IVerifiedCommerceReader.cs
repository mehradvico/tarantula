namespace Tarantula.Application.Abstractions;

/// <summary>Financial facts confirmed by the shop backend, independent of browser events.</summary>
public sealed record VerifiedCommerceData(long Purchases, long Refunds, double PurchaseValue, double RefundValue);

public interface IVerifiedCommerceReader
{
    /// <summary>Returns null only when the read-only business database is not configured.</summary>
    Task<VerifiedCommerceData?> GetAsync(int days, CancellationToken cancellationToken);
}
