using System.Globalization;
using System.Text;
using Tarantula.Application.Reporting;

namespace Tarantula.Infrastructure.Reporting;

internal sealed partial class BiExportRenderer
{
    private static byte[] Csv(BiReport report, string language, CancellationToken ct)
    {
        using var output = new MemoryStream();
        using var bounded = new ExportBudgetStream(output, new(MaximumBytes));
        using (var writer = new StreamWriter(bounded, new UTF8Encoding(true, true), 4096, leaveOpen: true) { NewLine = "\r\n" })
        {
            Write(Headers(report, language));
            foreach (var row in Rows(report, ct)) Write(row);
            void Write(ExportCell[] cells)
            {
                ct.ThrowIfCancellationRequested();
                writer.WriteLine(string.Join(',', cells.Select(CsvCell)));
            }
        }
        return output.ToArray();
    }

    private static string CsvCell(ExportCell cell)
    {
        var value = cell.Value;
        CheckText(value);
        // NUL/unsupported controls can silently truncate a spreadsheet import. Reject rather than lose data.
        if (value.Any(character => char.IsControl(character) && character is not ('\t' or '\r' or '\n')))
            throw new ExportSourceException();
        if (cell.Number && !ExcelNumber(value)) value = "'" + value;
        else if (!cell.Number)
        {
            var start = 0;
            while (start < value.Length && (char.IsWhiteSpace(value[start]) || char.IsControl(value[start])
                || char.GetUnicodeCategory(value[start]) == UnicodeCategory.Format)) start++;
            if (start < value.Length && value[start] is '=' or '+' or '-' or '@') value = "'" + value;
        }
        return "\"" + value.Replace("\"", "\"\"") + "\"";
    }
}
