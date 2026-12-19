using Tarantula.Application.Abstractions;
using Tarantula.Application.Common;
using Tarantula.Application.Reporting;

namespace Tarantula.Application.Tests;

public sealed class BiMetricTests
{
    private sealed class Registry : IProjectRegistry
    {
        public Task<ProjectInfo?> FindByReadKeyAsync(string key, CancellationToken ct) => Task.FromResult<ProjectInfo?>(key is "demo" or "pastil" ? new(key, key, []) : null);
        public Task<ProjectInfo?> FindByWriteKeyAsync(string key, CancellationToken ct) => Task.FromResult<ProjectInfo?>(null);
    }
    private sealed class Reader : IBiReportReader
    {
        public int Calls;
        public string? Project;
        public BiQuerySpec? Query;
        public bool Available = true, Truncated;
        public Dictionary<string, long> Counts = new() { ["events"] = 1, ["sessions"] = 3, ["page_views"] = 2, ["users"] = long.MaxValue };
        public Task<BiReportData> ReadAsync(string project, BiQuerySpec spec, DateTimeOffset at, CancellationToken ct)
        {
            Calls++; Project = project; Query = spec;
            var dimensions = (spec.Dimensions ?? []).ToDictionary(id => id, _ => "2026-11-22");
            var values = Counts.Where(item => spec.Measures!.Contains(item.Key)).ToDictionary(item => item.Key, item => item.Value);
            return Task.FromResult(new BiReportData(Available, [new BiRow(dimensions, values)], Truncated));
        }
    }
    private static BiMetricQuery Query() => new("web_behavior", 1, 7, ["day"], ["events_per_session"], []);
    private static GetBiMetricsHandler Handler(Reader reader)
    { var registry = new Registry(); return new(registry, new GetBiReportHandler(registry, reader, TimeProvider.System)); }

    [Fact]
    public async Task Catalog_is_project_scoped_and_explicit_about_nonadditive_metrics()
    {
        var handler = new GetBiModelsHandler(new Registry());
        var demo = await handler.HandleAsync(new("demo"), default);
        Assert.Single(demo.Value!.Models); Assert.Equal(3, (await handler.HandleAsync(new("pastil"), default)).Value!.Models.Count);
        Assert.Equal(ErrorKind.Unauthorized, (await handler.HandleAsync(new("write-key"), default)).Error!.Kind);
        var model = demo.Value.Models[0];
        Assert.False(model.Metrics.Single(metric => metric.Id == "users").Additive);
        Assert.False(model.Metrics.Single(metric => metric.Id == "events_per_session").Additive);
        Assert.True(model.Metrics.Single(metric => metric.Id == "events").Additive);
    }

    [Fact]
    public async Task Bad_auth_version_scope_and_derived_sort_do_not_read_the_source()
    {
        var reader = new Reader(); var handler = Handler(reader);
        Assert.Equal(ErrorKind.Unauthorized, (await handler.HandleAsync(new("wrong", null), default)).Error!.Kind);
        Assert.Equal("metric_model_version_mismatch", (await handler.HandleAsync(new("demo", Query() with { Version = 2 }), default)).Error!.Code);
        Assert.Equal(ErrorKind.Forbidden, (await handler.HandleAsync(new("demo", Query() with { Model = "product_commerce" }), default)).Error!.Kind);
        Assert.Equal("metric_sort_not_supported", (await handler.HandleAsync(new("demo", Query() with { SortBy = "events_per_session" }), default)).Error!.Code);
        Assert.Equal(ErrorKind.Validation, (await handler.HandleAsync(new("demo", Query() with { Filters = [new("events_per_session", "gte", "1")] }), default)).Error!.Kind);
        Assert.Equal(0, reader.Calls);
    }

    [Fact]
    public async Task Dependencies_use_the_existing_query_and_exact_counts_and_ratio_precision_are_preserved()
    {
        var reader = new Reader { Truncated = true };
        var result = await Handler(reader).HandleAsync(new("demo", Query() with { Metrics = ["users", "events_per_session"] }), default);
        Assert.True(result.IsSuccess); Assert.Equal("demo", reader.Project); Assert.True(result.Value!.Truncated);
        var row = Assert.Single(result.Value.Rows);
        Assert.Equal("9223372036854775807", row.Values["users"]); Assert.Equal("0.3333", row.Values["events_per_session"]);
        Assert.Equal(new[] { "events", "sessions", "users" }, reader.Query!.Measures!.OrderBy(value => value).ToArray());
        Assert.Equal(reader.Query.SortBy, result.Value.SourceQuery.SortBy);
        Assert.Equal("نشست یکتا", BiSemanticDefinitions.Find("web_behavior")!.Metrics.Single(metric => metric.Id == "sessions").Label.Fa);
    }

    [Fact]
    public async Task Zero_denominator_is_null_and_source_failure_missing_or_negative_counts_are_errors()
    {
        var reader = new Reader(); var handler = Handler(reader); reader.Counts["sessions"] = 0;
        var result = await handler.HandleAsync(new("demo", Query()), default);
        Assert.Null(Assert.Single(result.Value!.Rows).Values["events_per_session"]);
        reader.Available = false;
        Assert.Equal(ErrorKind.Unavailable, (await handler.HandleAsync(new("demo", Query()), default)).Error!.Kind);
        reader.Available = true; reader.Counts.Remove("sessions");
        Assert.Equal("metric_source_invalid", (await handler.HandleAsync(new("demo", Query()), default)).Error!.Code);
        reader.Counts["sessions"] = -1;
        Assert.Equal("metric_source_invalid", (await handler.HandleAsync(new("demo", Query()), default)).Error!.Code);
    }
}
