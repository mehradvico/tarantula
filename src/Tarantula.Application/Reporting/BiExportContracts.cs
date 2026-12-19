using Tarantula.Application.Common;

namespace Tarantula.Application.Reporting;

public enum BiExportFormat { Csv, Xlsx }

public sealed record BiExportFile(byte[] Content, string ContentType, string FileName,
    bool Truncated, DateTimeOffset GeneratedAt);

public interface IBiExportRenderer
{
    Result<BiExportFile> Render(BiReport report, BiExportFormat format, string language, CancellationToken cancellationToken);
}

public sealed record GetBiExportQuery(string ReadKey, BiQuerySpec? Query, string? Format = "csv", string? Language = "fa");
