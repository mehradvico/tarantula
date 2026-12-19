using System.Globalization;
using Tarantula.Application.Abstractions;
using Tarantula.Application.Common;

namespace Tarantula.Application.Analytics;

public sealed record GetVendorAttributionQuery(string ReadKey, int? Days, string Kind, string VendorId);
public sealed record AttributedProduct(string ProductId, string Name, long Impressions, long Views, long CartAdds, long CartUnits);
public sealed record VendorAttributionReport(int Days, string Kind, string VendorId, bool VerifiedAvailable,
    IReadOnlyList<AttributedProduct> Products, IReadOnlyList<VerifiedLinkPurchases> Links);

public sealed class GetVendorAttributionHandler(IProjectRegistry projects, IVendorAttributionActivityReader activity,
    IVendorAttributionFactsReader facts, IVendorEligibilityReader eligibility) : IQueryHandler<GetVendorAttributionQuery, VendorAttributionReport>
{
    public async Task<Result<VendorAttributionReport>> HandleAsync(GetVendorAttributionQuery query, CancellationToken ct)
    {
        var project = await projects.FindByReadKeyAsync(query.ReadKey, ct);
        if (project is null) return Fail(ErrorKind.Unauthorized, "unknown_read_key", "Unknown read key.");
        if (project.Id != "pastil") return Fail(ErrorKind.Forbidden, "project_not_supported", "This connector belongs to Pastil.");
        var days = query.Days ?? 7;
        if (days is not (7 or 30)) return Fail(ErrorKind.Validation, "invalid_days", "days must be 7 or 30.");
        if (query.Kind is not ("store" or "clinic" or "groomer" or "coach" or "school" or "pansion")
            || !long.TryParse(query.VendorId, NumberStyles.None, CultureInfo.InvariantCulture, out var id) || id <= 0)
            return Fail(ErrorKind.Validation, "invalid_vendor", "Unknown Vendor kind or id.");
        var vendorId = id.ToString(CultureInfo.InvariantCulture);
        var allowed = await eligibility.GetEligibilityAsync(query.Kind, id, ct);
        if (!allowed.Available) return Fail(ErrorKind.Unavailable, "business_not_connected", "Vendor eligibility is unavailable.");
        if (!allowed.Eligible) return Fail(ErrorKind.Forbidden, "vendor_not_eligible", "Only active, identity-approved Vendors are reportable.");
        var verified = await facts.GetAsync(days, query.Kind, id, ct);
        if (!verified.Available) return Result<VendorAttributionReport>.Success(new(days, query.Kind, vendorId, false, [], []));
        if (query.Kind != "store") return Result<VendorAttributionReport>.Success(new(days, query.Kind, vendorId, true, [], verified.Links));
        var rows = await activity.GetAsync(project.Id, days, vendorId, ct);
        var offers = verified.Products.ToDictionary(p => p.OfferId);
        var products = verified.Products.GroupBy(p => p.ProductId).ToDictionary(p => p.Key, p => p.First());
        var attributed = new List<AttributedProduct>();
        foreach (var row in rows)
        {
            if (row.VendorId.Length > 0 && row.VendorId != vendorId) continue;
            VendorProductOwner? owner;
            if (row.ReferenceKind == "product_item") offers.TryGetValue(row.ReferenceId, out owner);
            else if (row.ReferenceKind == "product" && row.VendorId == vendorId) products.TryGetValue(row.ReferenceId, out owner);
            else continue;
            if (owner is null) continue;
            // Only cart offers have unambiguous ownership without an explicit public Vendor context.
            attributed.Add(new(owner.ProductId, owner.Name, row.VendorId == vendorId ? row.Impressions : 0,
                row.VendorId == vendorId ? row.Views : 0, row.ReferenceKind == "product_item" ? row.CartAdds : 0,
                row.ReferenceKind == "product_item" ? row.CartUnits : 0));
        }
        var result = attributed.GroupBy(p => p.ProductId).Select(group => new AttributedProduct(group.Key, group.First().Name,
            group.Sum(p => p.Impressions), group.Sum(p => p.Views), group.Sum(p => p.CartAdds), group.Sum(p => p.CartUnits)))
            .OrderByDescending(p => p.Views).ThenByDescending(p => p.Impressions).ThenBy(p => p.ProductId).ToArray();
        return Result<VendorAttributionReport>.Success(new(days, query.Kind, vendorId, true, result, verified.Links));
    }
    private static Result<VendorAttributionReport> Fail(ErrorKind kind, string code, string message) => Result<VendorAttributionReport>.Failure(kind, code, message);
}
