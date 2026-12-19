namespace Tarantula.Application.Abstractions;

public sealed record ProductActivity(string ReferenceId, string ReferenceKind, long Views, long CartAdds,
    long CartUnits, long PurchaseEvents, long PurchasedUnits, string VendorId = "");
public interface IProductActivityReader
{
    Task<IReadOnlyList<ProductActivity>> GetAsync(string projectId, int days, CancellationToken cancellationToken);
}

public sealed record ProductCatalogEntry(string ProductId, string ProductItemId, string Name, string VendorId = "");
public sealed record ProductSales(string ProductId, string Name, long Orders, long Units);
public sealed record StorePerformanceData(bool Available, IReadOnlyList<ProductCatalogEntry> Catalog,
    IReadOnlyList<ProductSales> Sales);
public sealed record ServicePerformance(long VendorId, string VendorName, long ServiceId, string ServiceName,
    long PackageId, string PackageName, long Bookings);
public sealed record ServicePerformanceData(bool Available, long Bookings, IReadOnlyList<ServicePerformance> Services);

/// <summary>Only public catalog data and anonymous aggregates from approved read-only views.</summary>
public interface IVendorPerformanceReader
{
    Task<StorePerformanceData> GetStoreAsync(int days, IReadOnlyList<ProductActivity> activity, CancellationToken cancellationToken);
    Task<ServicePerformanceData> GetServicesAsync(int days, VendorKind kind, CancellationToken cancellationToken);
}
