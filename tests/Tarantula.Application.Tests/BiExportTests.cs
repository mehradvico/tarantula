using Tarantula.Application.Abstractions;
using Tarantula.Application.Common;
using Tarantula.Application.Reporting;

namespace Tarantula.Application.Tests;

// Source only: verification is intentionally left to the owner per the no-build/no-test instruction.
public sealed class BiExportTests
{
    private sealed class Registry : IProjectRegistry
    {
        public Task<ProjectInfo?> FindByReadKeyAsync(string key, CancellationToken ct) => Task.FromResult<ProjectInfo?>(key == "demo" ? new("demo", "Demo", []) : null);
        public Task<ProjectInfo?> FindByWriteKeyAsync(string key, CancellationToken ct) => Task.FromResult<ProjectInfo?>(null);
    }
    private sealed class Source : IBiReportReader
    {
        public int Calls;
        public bool Available = true;
        public string? Project;
        public Task<BiReportData> ReadAsync(string project, BiQuerySpec spec, DateTimeOffset at, CancellationToken ct)
        { Calls++; Project = project; return Task.FromResult(new BiReportData(Available, [], false)); }
    }
    private sealed class Renderer : IBiExportRenderer
    {
        public int Calls;
        public BiExportFormat Format;
        public string? Language;
        public Result<BiExportFile> Render(BiReport report, BiExportFormat format, string language, CancellationToken ct)
        { Calls++; Format = format; Language = language; return Result<BiExportFile>.Success(new([1, 2], "application/test", "file.xlsx", report.Truncated, report.GeneratedAt)); }
    }
    private static BiQuerySpec Query() => new("events", 7, ["day"], ["events"], [], "events");
    private static GetBiExportHandler Handler(Source source, Renderer renderer)
    {
        var registry = new Registry();
        return new(registry, new GetBiReportHandler(registry, source, TimeProvider.System), renderer);
    }

    [Fact]
    public async Task Authentication_and_format_validation_happen_before_querying_or_rendering()
    {
        var source = new Source(); var renderer = new Renderer(); var handler = Handler(source, renderer);
        Assert.Equal(ErrorKind.Unauthorized, (await handler.HandleAsync(new("write-key", null, "pdf", "invalid"), default)).Error!.Kind);
        foreach (var invalid in new[] { new GetBiExportQuery("demo", Query(), "pdf"), new("demo", Query(), "xlsx", "de"), new("demo", Query(), null) })
            Assert.Equal(ErrorKind.Validation, (await handler.HandleAsync(invalid, default)).Error!.Kind);
        Assert.Equal(0, source.Calls); Assert.Equal(0, renderer.Calls);
    }

    [Fact]
    public async Task Business_scope_and_source_failures_are_preserved_without_empty_success_files()
    {
        var source = new Source(); var renderer = new Renderer(); var handler = Handler(source, renderer);
        var business = new BiQuerySpec("product_sales", 7, ["product"], ["orders"], [], "orders");
        Assert.Equal(ErrorKind.Forbidden, (await handler.HandleAsync(new("demo", business), default)).Error!.Kind);
        Assert.Equal(0, source.Calls);
        source.Available = false;
        var failed = await handler.HandleAsync(new("demo", Query()), default);
        Assert.Equal(ErrorKind.Unavailable, failed.Error!.Kind); Assert.Null(failed.Value); Assert.Equal(0, renderer.Calls);
    }

    [Fact]
    public async Task Valid_exports_use_the_existing_project_report_and_the_requested_language()
    {
        var source = new Source(); var renderer = new Renderer();
        var result = await Handler(source, renderer).HandleAsync(new("demo", Query(), "xlsx", "en"), default);
        Assert.True(result.IsSuccess); Assert.Equal("demo", source.Project);
        Assert.Equal(1, renderer.Calls); Assert.Equal(BiExportFormat.Xlsx, renderer.Format); Assert.Equal("en", renderer.Language);
    }
}
