using Tarantula.Application.Abstractions;
using Tarantula.Application.Common;

namespace Tarantula.Application.Reporting;

public sealed class GetBiExportHandler(IProjectRegistry projects,
    IQueryHandler<GetBiReportQuery, BiReport> reports, IBiExportRenderer renderer)
    : IQueryHandler<GetBiExportQuery, BiExportFile>
{
    public async Task<Result<BiExportFile>> HandleAsync(GetBiExportQuery query, CancellationToken ct)
    {
        ct.ThrowIfCancellationRequested();
        if (await projects.FindByReadKeyAsync(query.ReadKey, ct) is null)
            return Result<BiExportFile>.Failure(ErrorKind.Unauthorized, "unknown_read_key", "Unknown read key.");

        if (query.Format is not ("csv" or "xlsx") || query.Language is not ("fa" or "en"))
            return Result<BiExportFile>.Failure(ErrorKind.Validation, "invalid_report_export", "Choose csv/xlsx and fa/en.");

        // Reuse the original report use case: exports do not widen the project's data permissions.
        var result = await reports.HandleAsync(new(query.ReadKey, query.Query), ct);
        if (result.Error is { } error) return Result<BiExportFile>.Failure(error);
        if (result.Value is null)
            return Result<BiExportFile>.Failure(ErrorKind.Unavailable, "report_source_unavailable", "The report source is unavailable.");

        ct.ThrowIfCancellationRequested();
        return renderer.Render(result.Value, query.Format == "csv" ? BiExportFormat.Csv : BiExportFormat.Xlsx, query.Language, ct);
    }
}
