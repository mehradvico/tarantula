using Tarantula.Application.Abstractions;
using Tarantula.Application.Analytics;
namespace Tarantula.Application.Tests;
public class VendorPerformanceEligibilityTests
{
    private sealed class Projects : IProjectRegistry
    {
        public Task<ProjectInfo?> FindByWriteKeyAsync(string key,CancellationToken ct)=>Task.FromResult<ProjectInfo?>(null);
        public Task<ProjectInfo?> FindByReadKeyAsync(string key,CancellationToken ct)=>Task.FromResult<ProjectInfo?>(new("pastil","Pastil",[]));
    }
    private sealed class Activity : IProductActivityReader
    {
        public Task<IReadOnlyList<ProductActivity>> GetAsync(string project,int days,CancellationToken ct)=>Task.FromResult<IReadOnlyList<ProductActivity>>([
            new("99","product",3,0,0,0,0,"12"), new("99","product",100,0,0,0,0,"16"),
            new("99","product",50,0,0,0,0),new("501","product_item",0,2,2,0,0),new("502","product_item",0,9,9,0,0)]);
    }
    private sealed class Facts(bool available) : IVendorPerformanceReader
    {
        public Task<StorePerformanceData> GetStoreAsync(int days,IReadOnlyList<ProductActivity> activity,CancellationToken ct)=>Task.FromResult(new StorePerformanceData(available,[new("99","501","Shared product","12")],[]));
        public Task<ServicePerformanceData> GetServicesAsync(int days,VendorKind kind,CancellationToken ct)=>Task.FromResult(new ServicePerformanceData(available,0,[]));
    }
    [Fact] public async Task Shared_products_do_not_import_views_or_offers_from_ineligible_vendors()
    {
        var report=await new GetVendorPerformanceHandler(new Projects(),new Activity(),new Facts(true)).HandleAsync(new("read",7,"store"),default);
        var row=Assert.Single(report.Value!.Products); Assert.Equal(3,row.Views); Assert.Equal(2,row.CartAdds);
    }
    [Fact] public async Task Unknown_eligibility_never_falls_back_to_raw_browser_products()
    {
        var report=await new GetVendorPerformanceHandler(new Projects(),new Activity(),new Facts(false)).HandleAsync(new("read",7,"store"),default);
        Assert.False(report.Value!.BusinessAvailable); Assert.Empty(report.Value.Products);
    }
}
