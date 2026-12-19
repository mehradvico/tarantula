using System.Text.RegularExpressions;
using Tarantula.Application.Abstractions;
using Tarantula.Application.Analytics;

namespace Tarantula.Application.Tests;

public sealed class Phase2ReportTests
{
    private sealed class Registry : IProjectRegistry
    {
        public Task<ProjectInfo?> FindByWriteKeyAsync(string key, CancellationToken ct) => Task.FromResult<ProjectInfo?>(null);
        public Task<ProjectInfo?> FindByReadKeyAsync(string key, CancellationToken ct) =>
            Task.FromResult(key == "read" ? new ProjectInfo("pastil", "A", []) : null);
    }
    private sealed class Reader : IBehaviorReportsReader, IVendorTrafficReader
    {
        public string? Project; public string? Reference; public string? Pattern;
        public Task<FunnelData> FunnelAsync(string project, int days, IReadOnlyList<string> events, int window, CancellationToken ct)
        { Project = project; return Task.FromResult(new FunnelData(window, 0, 0, [])); }
        public Task<PathData> PathsAsync(string project, int days, CancellationToken ct)
        { Project = project; return Task.FromResult(new PathData(0, [], [])); }
        public Task<RetentionData> RetentionAsync(string project, int days, CancellationToken ct)
        { Project = project; return Task.FromResult(new RetentionData([], [])); }
        public Task<AudienceData> AudienceAsync(string project, int days, IReadOnlyList<string> events, string match, int minimum, CancellationToken ct)
        { Project = project; return Task.FromResult(new AudienceData(match, minimum, 0, 0)); }
        public Task<VendorTrafficData> GetAsync(string project, int days, string reference, string pattern, CancellationToken ct)
        { Project = project; Reference = reference; Pattern = pattern; return Task.FromResult(new VendorTrafficData(0, 0, 0, 0, 0, 0, [], [])); }
    }

    [Fact]
    public async Task Reports_never_query_data_for_an_unknown_key()
    {
        var reader = new Reader();
        var result = await new GetBehaviorReportHandler(new Registry(), reader).HandleAsync(new("wrong", 7, "paths"), default);
        Assert.Equal("unknown_read_key", result.Error!.Code);
        Assert.Null(reader.Project);
    }

    [Theory]
    [InlineData("funnel", "$heartbeat", "view_item")]
    [InlineData("funnel", "view_item", "x' OR 1=1")]
    [InlineData("audience", "", "purchase")]
    public async Task Invalid_event_names_do_not_reach_the_reader(string kind, string first, string second)
    {
        var reader = new Reader();
        var result = await new GetBehaviorReportHandler(new Registry(), reader).HandleAsync(new("read", 7, kind, [first, second]), default);
        Assert.Equal("invalid_events", result.Error!.Code);
        Assert.Null(reader.Project);
    }

    [Fact]
    public async Task Read_key_resolves_the_project_and_vendor_path_has_a_numeric_boundary()
    {
        var reader = new Reader();
        var result = await new GetVendorTrafficHandler(new Registry(), reader, TimeProvider.System, new Eligibility())
            .HandleAsync(new("read", 7, "store", "12"), default);
        Assert.Null(result.Error);
        Assert.Equal("pastil", reader.Project);
        Assert.Equal("store:12", reader.Reference);
        Assert.Matches(reader.Pattern!, "/store/petshop/12-name");
        Assert.DoesNotMatch(reader.Pattern!, "/store/petshop/123-name");
        Assert.DoesNotMatch(reader.Pattern!, "/store/products/12");
        Assert.Equal(8, result.Value!.Traffic.Daily.Count);
    }
}
