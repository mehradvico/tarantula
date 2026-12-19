using Tarantula.Application.Abstractions;
using Tarantula.Application.Analytics;

namespace Tarantula.Application.Tests;
public sealed class VendorAttributionTests
{
    private sealed class Registry : IProjectRegistry
    {
        public Task<ProjectInfo?> FindByWriteKeyAsync(string key, CancellationToken ct) => Task.FromResult<ProjectInfo?>(null);
        public Task<ProjectInfo?> FindByReadKeyAsync(string key, CancellationToken ct) =>
            Task.FromResult<ProjectInfo?>(key == "unknown" ? null : new(key == "read" ? "pastil" : "other", "Fixture", []));
    }
    private sealed class Activity : IVendorAttributionActivityReader
    {
        public Task<IReadOnlyList<VendorProductActivity>> GetAsync(string project, int days, string vendorId, CancellationToken ct) =>
            Task.FromResult<IReadOnlyList<VendorProductActivity>>([
                new("99", "product", "12", 5, 3, 0, 0),
                new("99", "product", "", 0, 100, 0, 0), // shared page without explicit Vendor
                new("99", "product", "123", 0, 50, 0, 0),
                new("100", "product", "12", 0, 20, 0, 0), // not owned by this Vendor
                new("501", "product_item", "", 0, 0, 2, 3), // offer ownership from server catalog
                new("502", "product_item", "12", 0, 0, 9, 9), // another Vendor's offer
                new("501", "product_item", "123", 0, 0, 9, 9), // forged explicit owner
            ]);
    }
    private sealed class Facts(bool available = true) : IVendorAttributionFactsReader
    {
        public int Calls;
        public Task<VendorAttributionFacts> GetAsync(int days, string kind, long vendorId, CancellationToken ct)
        { Calls++; return Task.FromResult(new VendorAttributionFacts(available, available ? [new("99", "501", "Product")] : [], available ? [new("link", 2)] : [])); }
    }
    [Fact] public async Task Shared_views_and_foreign_offers_are_not_credited_to_a_vendor()
    {
        var result = await new GetVendorAttributionHandler(new Registry(), new Activity(), new Facts(), new Eligibility()).HandleAsync(new("read", 7, "store", "12"), default);
        var row = Assert.Single(result.Value!.Products);
        Assert.Equal(5, row.Impressions); Assert.Equal(3, row.Views); Assert.Equal(2, row.CartAdds); Assert.Equal(3, row.CartUnits);
        Assert.Equal(2, Assert.Single(result.Value.Links).Purchases);
    }
    [Fact] public async Task Other_projects_cannot_read_Pastil_payment_facts()
    {
        var facts = new Facts();
        var result = await new GetVendorAttributionHandler(new Registry(), new Activity(), facts, new Eligibility()).HandleAsync(new("other", 7, "store", "12"), default);
        Assert.Equal("project_not_supported", result.Error!.Code); Assert.Equal(0, facts.Calls);
    }
    [Fact] public async Task Unavailable_facts_do_not_become_zero_confirmed_purchases()
    {
        var result = await new GetVendorAttributionHandler(new Registry(), new Activity(), new Facts(false), new Eligibility()).HandleAsync(new("read", 7, "store", "12"), default);
        Assert.False(result.Value!.VerifiedAvailable); Assert.Empty(result.Value.Products);
    }
    [Fact] public async Task A_direct_ineligible_id_cannot_read_payment_or_product_facts()
    {
        var facts = new Facts();
        var result = await new GetVendorAttributionHandler(new Registry(), new Activity(), facts, new Eligibility(false)).HandleAsync(new("read",7,"store","12"), default);
        Assert.Equal("vendor_not_eligible",result.Error!.Code); Assert.Equal(0,facts.Calls);
    }
}
