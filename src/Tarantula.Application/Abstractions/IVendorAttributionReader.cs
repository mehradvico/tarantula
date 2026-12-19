namespace Tarantula.Application.Abstractions;

public sealed record VendorProductActivity(string ReferenceId, string ReferenceKind, string VendorId, long Impressions, long Views, long CartAdds, long CartUnits);
public sealed record VendorProductOwner(string ProductId, string OfferId, string Name);
public sealed record VerifiedLinkPurchases(string LinkId, long Purchases);
public sealed record VendorAttributionFacts(bool Available, IReadOnlyList<VendorProductOwner> Products, IReadOnlyList<VerifiedLinkPurchases> Links);
public interface IVendorAttributionActivityReader
{
    Task<IReadOnlyList<VendorProductActivity>> GetAsync(string project, int days, string vendorId, CancellationToken ct);
}
public interface IVendorAttributionFactsReader
{
    Task<VendorAttributionFacts> GetAsync(int days, string kind, long vendorId, CancellationToken ct);
}
