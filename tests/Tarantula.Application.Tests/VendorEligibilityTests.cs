using Tarantula.Application.Abstractions;
using Tarantula.Application.Analytics;
using Tarantula.Application.Common;
namespace Tarantula.Application.Tests;
internal sealed class Eligibility(bool eligible = true, bool available = true) : IVendorEligibilityReader
{
    public Task<VendorEligibility> GetEligibilityAsync(string kind, long id, CancellationToken ct) => Task.FromResult(new VendorEligibility(available, eligible));
}
public sealed class VendorEligibilityTests
{
    private sealed class Registry : IProjectRegistry
    {
        public Task<ProjectInfo?> FindByWriteKeyAsync(string key, CancellationToken ct) => Task.FromResult<ProjectInfo?>(null);
        public Task<ProjectInfo?> FindByReadKeyAsync(string key, CancellationToken ct) => Task.FromResult<ProjectInfo?>(new("pastil", "Pastil", []));
    }
    private sealed class Events : IVendorTrafficReader
    {
        public int Calls;
        public Task<VendorTrafficData> GetAsync(string project, int days, string reference, string pattern, CancellationToken ct)
        { Calls++; return Task.FromResult(new VendorTrafficData(0, 0, 0, 0, 0, 0, [], [])); }
    }
    [Theory]
    [InlineData(false, true, ErrorKind.Forbidden, "vendor_not_eligible")]
    [InlineData(false, false, ErrorKind.Unavailable, "business_not_connected")]
    public async Task Ineligible_or_unverifiable_vendors_never_read_event_stats(bool eligible, bool available, ErrorKind kind, string code)
    {
        var events = new Events();
        var result = await new GetVendorTrafficHandler(new Registry(), events, TimeProvider.System, new Eligibility(eligible, available))
            .HandleAsync(new("read", 7, "store", "12"), default);
        Assert.Equal(kind, result.Error!.Kind); Assert.Equal(code, result.Error.Code); Assert.Equal(0, events.Calls);
    }
}
