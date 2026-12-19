using System.Globalization;
using Tarantula.Application.Abstractions;
using Tarantula.Application.Common;

namespace Tarantula.Application.Reporting;

public sealed record GetBiModelsQuery(string ReadKey);
public sealed class GetBiModelsHandler(IProjectRegistry projects) : IQueryHandler<GetBiModelsQuery, BiSemanticCatalog>
{
    public async Task<Result<BiSemanticCatalog>> HandleAsync(GetBiModelsQuery query, CancellationToken ct)
    {
        var project = await projects.FindByReadKeyAsync(query.ReadKey, ct);
        return project is null
            ? Result<BiSemanticCatalog>.Failure(ErrorKind.Unauthorized, "unknown_read_key", "Unknown read key.")
            : Result<BiSemanticCatalog>.Success(BiSemanticDefinitions.ForProject(project.Id));
    }
}

public sealed record GetBiMetricsQuery(string ReadKey, BiMetricQuery? Spec);
public sealed class GetBiMetricsHandler(IProjectRegistry projects, IQueryHandler<GetBiReportQuery, BiReport> reports)
    : IQueryHandler<GetBiMetricsQuery, BiMetricReport>
{
    public async Task<Result<BiMetricReport>> HandleAsync(GetBiMetricsQuery query, CancellationToken ct)
    {
        ct.ThrowIfCancellationRequested();
        var project = await projects.FindByReadKeyAsync(query.ReadKey, ct);
        if (project is null) return Failure(ErrorKind.Unauthorized, "unknown_read_key");
        var spec = query.Spec;
        if (spec is null || BiSemanticDefinitions.Find(spec.Model) is not { } model) return Failure(ErrorKind.Validation, "invalid_metric_query");
        if (model.PastilOnly && project.Id != "pastil") return Failure(ErrorKind.Forbidden, "project_not_supported");
        if (spec.Version != model.Version) return Failure(ErrorKind.Validation, "metric_model_version_mismatch");
        if (spec.Metrics is not { Count: >= 1 and <= 4 } || spec.Metrics.Distinct(StringComparer.Ordinal).Count() != spec.Metrics.Count)
            return Failure(ErrorKind.Validation, "invalid_metric_query");
        var metrics = new List<BiModelMetric>();
        foreach (var id in spec.Metrics)
        {
            var metric = model.Metrics.FirstOrDefault(candidate => candidate.Id == id);
            if (metric is null) return Failure(ErrorKind.Validation, "invalid_metric_query");
            metrics.Add(metric);
        }
        var fields = metrics.SelectMany(Dependencies).Distinct(StringComparer.Ordinal).ToArray();
        var sort = spec.SortBy ?? metrics[0].Numerator;
        // A derived-value ranking over an already-limited raw result would be misleading.
        if (!(spec.Dimensions ?? []).Contains(sort) && !model.Metrics.Any(metric => metric.Id == sort && metric.Kind == "count" && fields.Contains(metric.Numerator)))
            return Failure(ErrorKind.Validation, "metric_sort_not_supported");
        var sourceQuery = new BiQuerySpec(model.Dataset, spec.Days, spec.Dimensions, fields, spec.Filters, sort, spec.Descending, spec.Limit);
        if (BiQueryRules.Validate(sourceQuery) is not null) return Failure(ErrorKind.Validation, "invalid_metric_query");
        var source = await reports.HandleAsync(new(query.ReadKey, sourceQuery), ct);
        if (source.Error is { } error) return Result<BiMetricReport>.Failure(error);
        if (source.Value is not { } report || report.Rows is null || report.Rows.Count > spec.Limit)
            return Failure(ErrorKind.Unavailable, "metric_source_invalid");

        var rows = new List<BiMetricRow>();
        foreach (var row in report.Rows)
        {
            ct.ThrowIfCancellationRequested();
            if (row is null || row.Dimensions is null || row.Measures is null || fields.Any(field => !row.Measures.TryGetValue(field, out var value) || value < 0))
                return Failure(ErrorKind.Unavailable, "metric_source_invalid");
            var dimensions = new Dictionary<string, string>(StringComparer.Ordinal);
            foreach (var dimension in sourceQuery.Dimensions ?? [])
            {
                if (!row.Dimensions.TryGetValue(dimension, out var value) || value is null || value.Length > 4096)
                    return Failure(ErrorKind.Unavailable, "metric_source_invalid");
                dimensions.Add(dimension, value);
            }
            var values = new Dictionary<string, string?>(StringComparer.Ordinal);
            foreach (var metric in metrics)
            {
                var numerator = row.Measures[metric.Numerator];
                if (metric.Denominator is null) values.Add(metric.Id, numerator.ToString(CultureInfo.InvariantCulture));
                else
                {
                    var denominator = row.Measures[metric.Denominator];
                    values.Add(metric.Id, denominator == 0 ? null
                        : decimal.Round((decimal)numerator / denominator, metric.DecimalPlaces, MidpointRounding.ToEven).ToString("0.####", CultureInfo.InvariantCulture));
                }
            }
            rows.Add(new(dimensions, values));
        }
        var canonical = spec with
        {
            Dimensions = (spec.Dimensions ?? []).ToArray(), Metrics = metrics.Select(metric => metric.Id).ToArray(),
            Filters = (spec.Filters ?? []).ToArray(), SortBy = sort
        };
        var selectedDimensions = canonical.Dimensions!.Select(id => model.Dimensions.Single(dimension => dimension.Id == id)).ToArray();
        return Result<BiMetricReport>.Success(new(canonical, selectedDimensions, metrics, rows, report.Query, report.Truncated, report.GeneratedAt));
    }

    private static IEnumerable<string> Dependencies(BiModelMetric metric)
    {
        yield return metric.Numerator;
        if (metric.Denominator is { } denominator) yield return denominator;
    }

    private static Result<BiMetricReport> Failure(ErrorKind kind, string code) => Result<BiMetricReport>.Failure(kind, code, "The metric query cannot be completed.");
}
