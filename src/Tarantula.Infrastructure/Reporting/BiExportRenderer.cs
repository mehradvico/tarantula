using System.Globalization;
using Tarantula.Application.Common;
using Tarantula.Application.Reporting;

namespace Tarantula.Infrastructure.Reporting;

internal sealed partial class BiExportRenderer : IBiExportRenderer
{
    internal const int MaximumBytes = 4 * 1024 * 1024;
    private const int MaximumCellLength = 4096;
    private readonly record struct ExportCell(string Value, bool Number = false);

    public Result<BiExportFile> Render(BiReport report, BiExportFormat format, string language, CancellationToken ct)
    {
        ct.ThrowIfCancellationRequested();
        if (language is not ("fa" or "en") || format is not (BiExportFormat.Csv or BiExportFormat.Xlsx))
            return Result<BiExportFile>.Failure(ErrorKind.Validation, "invalid_report_export", "Invalid export format or language.");
        try
        {
            Validate(report);
            var content = format == BiExportFormat.Csv ? Csv(report, language, ct) : Xlsx(report, language, ct);
            ct.ThrowIfCancellationRequested();
            var extension = format == BiExportFormat.Csv ? "csv" : "xlsx";
            var contentType = format == BiExportFormat.Csv ? "text/csv; charset=utf-8" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
            var timestamp = report.GeneratedAt.UtcDateTime.ToString("yyyyMMdd-HHmmss", CultureInfo.InvariantCulture);
            var fileName = $"tarantula-{report.Query.Dataset}-{timestamp}{(report.Truncated ? "-limited" : "")}.{extension}";
            return Result<BiExportFile>.Success(new(content, contentType, fileName, report.Truncated, report.GeneratedAt));
        }
        catch (ExportLimitException)
        { return Result<BiExportFile>.Failure(ErrorKind.TooLarge, "report_export_too_large", "Narrow the report before downloading it."); }
        catch (ExportSourceException)
        { return Result<BiExportFile>.Failure(ErrorKind.Unavailable, "report_export_source_invalid", "The report cannot be exported safely."); }
    }

    private static void Validate(BiReport report)
    {
        if (report is null || BiQueryRules.Validate(report.Query) is not null || report.Columns is null || report.Rows is null
            || report.Columns.Count is < 1 or > 6 || report.Rows.Count > report.Query.Limit) throw new ExportSourceException();
        var query = BiQueryRules.Normalize(report.Query);
        var source = BiCatalogDefinitions.Find(query.Dataset)!;
        var expected = query.Dimensions!.Select(id => source.Dimensions.Single(field => field.Id == id))
            .Concat(query.Measures!.Select(id => source.Measures.Single(field => field.Id == id))).ToArray();
        if (!report.Columns.SequenceEqual(expected)) throw new ExportSourceException();
    }

    private static IEnumerable<ExportCell[]> Rows(BiReport report, CancellationToken ct)
    {
        foreach (var row in report.Rows)
        {
            ct.ThrowIfCancellationRequested();
            if (row is null || row.Measures is null || row.Dimensions is null) throw new ExportSourceException();
            var cells = new ExportCell[report.Columns.Count];
            for (var i = 0; i < cells.Length; i++)
            {
                var column = report.Columns[i];
                if (column.Type == "number")
                {
                    if (!row.Measures.TryGetValue(column.Id, out var value)) throw new ExportSourceException();
                    cells[i] = new(value.ToString(CultureInfo.InvariantCulture), true);
                }
                else
                {
                    if (!row.Dimensions.TryGetValue(column.Id, out var value) || value is null) throw new ExportSourceException();
                    CheckText(value);
                    cells[i] = new(value);
                }
            }
            yield return cells;
        }
    }

    private static void CheckText(string text)
    {
        if (text.Length > MaximumCellLength) throw new ExportLimitException();
        for (var i = 0; i < text.Length; i++)
        {
            if (!char.IsSurrogate(text[i])) continue;
            if (!char.IsHighSurrogate(text[i]) || i + 1 >= text.Length || !char.IsLowSurrogate(text[++i]))
                throw new ExportSourceException();
        }
    }

    // Excel stores numeric cells at 15 digits of precision. Longer integers stay literal text.
    private static bool ExcelNumber(string text) => text.AsSpan(text.StartsWith('-') ? 1 : 0).Length <= 15;
    private static ExportCell[] Headers(BiReport report, string language) => report.Columns.Select(column => new ExportCell(Label(column, language))).ToArray();
    private static string Label(BiField column, string language) => language == "fa" ? column.Label : column.Id switch
    {
        "day" => "Date", "event" => "Event", "page" => "Page", "referrer" => "Referrer", "country" => "Country",
        "events" => "Events", "users" => "Distinct visitors", "sessions" => "Distinct sessions", "page_views" => "Page views",
        "product" => "Product", "orders" => "Distinct orders", "units" => "Purchased units", "kind" => "Vendor type",
        "vendor" => "Vendor", "service" => "Service", "package" => "Package", "bookings" => "Distinct bookings", _ => column.Id
    };

    private static IEnumerable<ExportCell[]> Details(BiReport report, string language)
    {
        var fa = language == "fa";
        yield return [new(fa ? "ویژگی" : "Property"), new(fa ? "مقدار" : "Value")];
        yield return [new(fa ? "منبع" : "Dataset"), new(report.Query.Dataset)];
        yield return [new(fa ? "زمان دریافت؛ UTC" : "Generated at; UTC"), new(report.GeneratedAt.ToUniversalTime().ToString("O", CultureInfo.InvariantCulture))];
        if(report.Query.From is not null)
        {
            yield return [new(fa ? "از تاریخ؛ شامل" : "From date; inclusive"),new(report.Query.From)];
            yield return [new(fa ? "تا تاریخ؛ شامل" : "To date; inclusive"),new(report.Query.To!)];
            yield return [new(fa ? "منطقه زمانی" : "Time zone"),new("Asia/Tehran")];
        }
        else yield return [new(fa ? "بازه؛ روز" : "Window; days"), new(report.Query.Days.ToString(CultureInfo.InvariantCulture), true)];
        yield return [new(fa ? "تجمیع تاریخ؛ شروع هفته شنبه" : "Date aggregation; Saturday week start"),new(report.Query.GroupBy??"day")];
        yield return [new(fa ? "حد ردیف" : "Row limit"), new(report.Query.Limit.ToString(CultureInfo.InvariantCulture), true)];
        yield return [new(fa ? "ردیف‌های دریافتی" : "Returned rows"), new(report.Rows.Count.ToString(CultureInfo.InvariantCulture), true)];
        yield return [new(fa ? "نتیجه محدود شده است" : "Result truncated"), new(report.Truncated ? (fa ? "بله" : "Yes") : (fa ? "خیر" : "No"))];
        yield return [new(fa ? "دامنهٔ دسترسی" : "Data scope"), new(fa ? "پروژهٔ جاری؛ منابع کسب‌وکار فقط نمایندگی فعال، احرازشده و حذف‌نشده دارند." : "Current project; business sources include only active, identity-approved, nondeleted Vendors.")];
        yield return [new(fa ? "شمارش یکتا" : "Distinct counts"), new(fa ? "شمار یکتای گروه‌ها را جمع نکنید." : "Do not sum distinct counts across groups.")];
        yield return [new(fa ? "دقت عدد" : "Number precision"), new(fa ? "عدد صحیح بلندتر از ۱۵ رقم به‌صورت متن ذخیره می‌شود." : "Integers longer than 15 digits are stored as text.")];
    }
}

