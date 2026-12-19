using System.IO.Compression;
using System.Text;
using System.Xml.Linq;
using Tarantula.Application.Common;
using Tarantula.Application.Reporting;
using Tarantula.Infrastructure.Reporting;

namespace Tarantula.Infrastructure.Tests;

public sealed class BiExportRendererTests
{
    private static readonly XNamespace Ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
    private static BiReport Report(string page, long count, bool truncated = false)
    {
        var query = new BiQuerySpec("events", 7, ["page"], ["events"], [], "events");
        var source = BiCatalogDefinitions.Find("events")!;
        return new(query, [source.Dimensions.Single(field => field.Id == "page"), source.Measures.Single(field => field.Id == "events")],
            [new BiRow(new Dictionary<string, string> { ["page"] = page }, new Dictionary<string, long> { ["events"] = count })], truncated,
            new(2026, 11, 22, 9, 0, 0, TimeSpan.Zero));
    }
    private static XDocument Sheet(ZipArchive archive, string name)
    { using var stream = archive.GetEntry(name)!.Open(); return XDocument.Load(stream); }

    [Fact]
    public void Csv_protects_formula_text_and_large_integer_precision_and_keeps_utf8_business_values()
    {
        var result = new BiExportRenderer().Render(Report(" \t=SUM(1,2)", long.MaxValue), BiExportFormat.Csv, "en", default);
        Assert.True(result.IsSuccess);
        Assert.Equal(new byte[] { 0xef, 0xbb, 0xbf }, result.Value!.Content.Take(3).ToArray());
        var text = Encoding.UTF8.GetString(result.Value.Content);
        Assert.Contains("\"Page\",\"Events\"\r\n", text);
        Assert.Contains("\"' \t=SUM(1,2)\"", text); Assert.Contains("\"'9223372036854775807\"", text);
        var persian = new BiExportRenderer().Render(Report("کالا", 12), BiExportFormat.Csv, "en", default);
        Assert.Contains("کالا", Encoding.UTF8.GetString(persian.Value!.Content));
    }

    [Fact]
    public void Xlsx_is_a_real_package_with_literal_formula_text_exact_large_numbers_and_truncation_metadata()
    {
        var result = new BiExportRenderer().Render(Report("=HYPERLINK(\"https://example.test\")", long.MaxValue, true), BiExportFormat.Xlsx, "en", default);
        Assert.True(result.IsSuccess); Assert.True(result.Value!.Truncated); Assert.EndsWith("-limited.xlsx", result.Value.FileName);
        using var archive = new ZipArchive(new MemoryStream(result.Value.Content), ZipArchiveMode.Read);
        Assert.Equal(6, archive.Entries.Count); Assert.NotNull(archive.GetEntry("[Content_Types].xml"));
        var sheet = Sheet(archive, "xl/worksheets/sheet1.xml");
        Assert.Empty(sheet.Descendants(Ns + "f"));
        var cell = sheet.Descendants(Ns + "c").Single(item => (string?)item.Attribute("r") == "B2");
        Assert.Equal("inlineStr", (string?)cell.Attribute("t")); Assert.Equal("9223372036854775807", cell.Descendants(Ns + "t").Single().Value);
        Assert.Equal("0", (string?)sheet.Descendants(Ns + "sheetView").Single().Attribute("rightToLeft"));
        Assert.Contains(Sheet(archive, "xl/worksheets/sheet2.xml").Descendants(Ns + "t"), item => item.Value == "Yes");
        var relationships = archive.Entries.Where(entry => entry.FullName.EndsWith(".rels", StringComparison.Ordinal));
        foreach (var entry in relationships) { using var input = entry.Open(); Assert.DoesNotContain(XDocument.Load(input).Descendants(), item => item.Attribute("TargetMode") is not null); }
    }

    [Fact]
    public void Xlsx_escapes_literal_escape_patterns_and_controls_without_turning_them_into_xml_markup()
    {
        var result = new BiExportRenderer().Render(Report("_x0000_\0\r\n\t🙂", 123), BiExportFormat.Xlsx, "fa", default);
        Assert.True(result.IsSuccess);
        using var archive = new ZipArchive(new MemoryStream(result.Value!.Content), ZipArchiveMode.Read);
        var sheet = Sheet(archive, "xl/worksheets/sheet1.xml");
        Assert.Equal("1", (string?)sheet.Descendants(Ns + "sheetView").Single().Attribute("rightToLeft"));
        Assert.Contains(sheet.Descendants(Ns + "t"), item => item.Value == "_x005F_x0000__x0000__x000D_\n\t🙂");
        var number = sheet.Descendants(Ns + "c").Single(item => (string?)item.Attribute("r") == "B2");
        Assert.Equal("n", (string?)number.Attribute("t")); Assert.Equal("123", number.Element(Ns + "v")!.Value);
    }

    [Theory]
    [InlineData(BiExportFormat.Csv)]
    [InlineData(BiExportFormat.Xlsx)]
    public void Byte_quotas_and_cancellation_do_not_return_partial_success_files(BiExportFormat format)
    {
        var initial = Report("/", 1); var source = BiCatalogDefinitions.Find("events")!;
        var query = initial.Query with { Dimensions = ["page", "referrer"], Limit = 1000 };
        var report = initial with
        {
            Query = query, Columns = [source.Dimensions.Single(field => field.Id == "page"), source.Dimensions.Single(field => field.Id == "referrer"), source.Measures.Single(field => field.Id == "events")],
            Rows = Enumerable.Range(0, 1000).Select(_ => new BiRow(new Dictionary<string, string> { ["page"] = new('p', 4096), ["referrer"] = new('r', 4096) }, new Dictionary<string, long> { ["events"] = 1 })).ToArray()
        };
        var result = new BiExportRenderer().Render(report, format, "en", default);
        Assert.Equal(ErrorKind.TooLarge, result.Error!.Kind); Assert.Null(result.Value);
        using var cancelled = new CancellationTokenSource(); cancelled.Cancel();
        Assert.ThrowsAny<OperationCanceledException>(() => { new BiExportRenderer().Render(initial, format, "en", cancelled.Token); });
    }

    [Fact]
    public void Unsupported_text_and_missing_values_are_errors_instead_of_silent_cell_loss()
    {
        var renderer = new BiExportRenderer();
        Assert.Equal(ErrorKind.Unavailable, renderer.Render(Report("a\0b", 1), BiExportFormat.Csv, "en", default).Error!.Kind);
        Assert.Equal(ErrorKind.Unavailable, renderer.Render(Report(new string('\ud800', 1), 1), BiExportFormat.Xlsx, "en", default).Error!.Kind);
        Assert.Equal(ErrorKind.TooLarge, renderer.Render(Report(new string('x', 4097), 1), BiExportFormat.Xlsx, "en", default).Error!.Kind);
    }
}
