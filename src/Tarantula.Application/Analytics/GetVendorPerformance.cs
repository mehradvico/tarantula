using Tarantula.Application.Abstractions;
using Tarantula.Application.Common;

namespace Tarantula.Application.Analytics;

public sealed record GetVendorPerformanceQuery(string ReadKey, int? Days, string? Kind);
public sealed record ProductPerformance(string ProductId, string Name, bool Resolved, long Views,
    long CartAdds, long CartUnits, long PurchaseEvents, long PurchasedUnits, long? ConfirmedOrders, long? ConfirmedUnits);
public sealed record VendorPerformanceReport(int Days, string Kind, bool BusinessAvailable,
    IReadOnlyList<ProductPerformance> Products, long Bookings, IReadOnlyList<ServicePerformance> Services, bool EligibilityFiltered = true);

public sealed class GetVendorPerformanceHandler(IProjectRegistry projects, IProductActivityReader activityReader,
    IVendorPerformanceReader businessReader) : IQueryHandler<GetVendorPerformanceQuery, VendorPerformanceReport>
{
    public async Task<Result<VendorPerformanceReport>> HandleAsync(GetVendorPerformanceQuery query, CancellationToken cancellationToken)
    {
        var project = await projects.FindByReadKeyAsync(query.ReadKey, cancellationToken);
        if (project is null)
            return Result<VendorPerformanceReport>.Failure(ErrorKind.Unauthorized, "unknown_read_key", "Unknown read key.");
        var days = query.Days ?? 7;
        if (days is not (7 or 30))
            return Result<VendorPerformanceReport>.Failure(ErrorKind.Validation, "invalid_days", "days must be 7 or 30.");
        var key = (query.Kind ?? "store").ToLowerInvariant();
        var kind = key switch { "store" => VendorKind.Store, "clinic" => VendorKind.Clinic,
            "groomer" => VendorKind.Groomer, "coach" => VendorKind.Coach,
            "school" => VendorKind.School, "pansion" => VendorKind.Pansion, _ => (VendorKind)0 };
        if (kind == 0)
            return Result<VendorPerformanceReport>.Failure(ErrorKind.Validation, "invalid_kind", "Unknown Vendor kind.");

        // A different project's read key must never expose Pastil's catalog or reservations.
        if (kind != VendorKind.Store)
        {
            var services = project.Id == "pastil"
                ? await businessReader.GetServicesAsync(days, kind, cancellationToken)
                : new ServicePerformanceData(false, 0, []);
            return Result<VendorPerformanceReport>.Success(new(days, key, services.Available, [], services.Bookings, services.Services));
        }

        var activity = await activityReader.GetAsync(project.Id, days, cancellationToken);
        var store = project.Id == "pastil"
            ? await businessReader.GetStoreAsync(days, activity, cancellationToken)
            : new StorePerformanceData(false, [], []);
        if (!store.Available)
            return Result<VendorPerformanceReport>.Success(new(days, key, false, [], 0, []));
        var products = store.Catalog.GroupBy(row => row.ProductId).ToDictionary(g => g.Key, g => g.First());
        var offers = store.Catalog.ToDictionary(row => row.ProductItemId);
        var rows = activity.Where(row => row.VendorId.Length == 0 || store.Catalog.Any(owner => owner.VendorId==row.VendorId &&
            (row.ReferenceKind=="product_item" ? owner.ProductItemId==row.ReferenceId : owner.ProductId==row.ReferenceId))).Select(row =>
        {
            ProductCatalogEntry? product = null;
            if (row.ReferenceKind == "product_item") offers.TryGetValue(row.ReferenceId, out product);
            else products.TryGetValue(row.ReferenceId, out product);
            var id = product?.ProductId ?? (row.ReferenceKind == "product_item" ? $"offer:{row.ReferenceId}" : row.ReferenceId);
            var name = product?.Name ?? (row.ReferenceKind == "product_item" ? $"گزینهٔ فروش #{row.ReferenceId}" : $"کالا #{row.ReferenceId}");
            return new ProductPerformance(id, name, product is not null, row.VendorId.Length > 0 ? row.Views : 0, row.CartAdds, row.CartUnits,
                row.ReferenceKind=="product_item" || row.VendorId.Length>0 ? row.PurchaseEvents : 0,
                row.ReferenceKind=="product_item" || row.VendorId.Length>0 ? row.PurchasedUnits : 0,
                store.Available && product is not null ? 0 : null, store.Available && product is not null ? 0 : null);
        }).Where(row => row.Resolved).Concat(store.Sales.Select(s => new ProductPerformance(s.ProductId, s.Name, true, 0, 0, 0, 0, 0, s.Orders, s.Units)));
        var result = rows.GroupBy(row => row.ProductId).Select(group => new ProductPerformance(group.Key,
            group.FirstOrDefault(row => row.Resolved)?.Name ?? group.First().Name, group.Any(row => row.Resolved),
            group.Sum(row => row.Views), group.Sum(row => row.CartAdds), group.Sum(row => row.CartUnits),
            group.Sum(row => row.PurchaseEvents), group.Sum(row => row.PurchasedUnits),
            group.Any(row => row.ConfirmedOrders.HasValue) ? group.Sum(row => row.ConfirmedOrders ?? 0) : null,
            group.Any(row => row.ConfirmedUnits.HasValue) ? group.Sum(row => row.ConfirmedUnits ?? 0) : null))
            .Where(row => row.Views>0 || row.CartAdds>0 || row.PurchaseEvents>0 || row.ConfirmedOrders>0)
            .OrderByDescending(row => row.Views).ThenBy(row => row.ProductId).ToList();
        return Result<VendorPerformanceReport>.Success(new(days, key, store.Available, result, 0, []));
    }
}
