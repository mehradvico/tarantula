using Tarantula.Application.Abstractions;
using Tarantula.Application.Analytics;

namespace Tarantula.Application.Tests;

public sealed class EcommerceReportTests
{
    private sealed class Registry(string projectId) : IProjectRegistry
    {
        public Task<ProjectInfo?> FindByWriteKeyAsync(string key, CancellationToken token) => Task.FromResult<ProjectInfo?>(null);
        public Task<ProjectInfo?> FindByReadKeyAsync(string key, CancellationToken token) =>
            Task.FromResult<ProjectInfo?>(key == "read" ? new ProjectInfo(projectId, "Test", []) : null);
    }

    private sealed class BrowserEvents : IEcommerceReader
    {
        public Task<EcommerceData> GetAsync(string projectId, int days, CancellationToken token) =>
            Task.FromResult(new EcommerceData(2, 1, 1, 0, 0, 0, [], []));
    }

    private sealed class FinancialFacts : IVerifiedCommerceReader
    {
        public int Calls { get; private set; }
        public Task<VerifiedCommerceData?> GetAsync(int days, CancellationToken token)
        {
            Calls++;
            return Task.FromResult<VerifiedCommerceData?>(new VerifiedCommerceData(3, 1, 4000, 500));
        }
    }

    [Fact]
    public async Task Verified_sales_are_separate_from_browser_events_and_only_read_for_Pastil()
    {
        var financial = new FinancialFacts();
        var pastil = await new GetEcommerceReportHandler(new Registry("pastil"), new BrowserEvents(), financial)
            .HandleAsync(new GetEcommerceReportQuery("read", 7), default);
        Assert.True(pastil.IsSuccess);
        Assert.Equal(0, pastil.Value!.Purchases);
        Assert.Equal(new VerifiedCommerceData(3, 1, 4000, 500), pastil.Value.VerifiedCommerce);

        var other = await new GetEcommerceReportHandler(new Registry("other"), new BrowserEvents(), financial)
            .HandleAsync(new GetEcommerceReportQuery("read", 7), default);
        Assert.Null(other.Value!.VerifiedCommerce);
        Assert.Equal(1, financial.Calls);
    }
}
