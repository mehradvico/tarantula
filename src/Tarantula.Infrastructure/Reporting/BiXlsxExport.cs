using System.Globalization;
using System.IO.Compression;
using System.Text;
using System.Xml;
using Tarantula.Application.Reporting;

namespace Tarantula.Infrastructure.Reporting;

internal sealed partial class BiExportRenderer
{
    private const string SpreadsheetNs = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
    private const string PackageRelationsNs = "http://schemas.openxmlformats.org/package/2006/relationships";
    private const string DocumentRelationsNs = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    private const string ContentTypesNs = "http://schemas.openxmlformats.org/package/2006/content-types";

    private static byte[] Xlsx(BiReport report, string language, CancellationToken ct)
    {
        using var output = new MemoryStream();
        using var bounded = new ExportBudgetStream(output, new(MaximumBytes));
        var xmlBudget = new ExportByteBudget(MaximumBytes);
        using (var archive = new ZipArchive(bounded, ZipArchiveMode.Create, leaveOpen: true))
        {
            WriteXml(archive, "[Content_Types].xml", xmlBudget, ContentTypes);
            WriteXml(archive, "_rels/.rels", xmlBudget, xml => Relationships(xml,
                [("rId1", "officeDocument", "xl/workbook.xml")]));
            WriteXml(archive, "xl/workbook.xml", xmlBudget, xml => Workbook(xml, language));
            WriteXml(archive, "xl/_rels/workbook.xml.rels", xmlBudget, xml => Relationships(xml,
                [("rId1", "worksheet", "worksheets/sheet1.xml"), ("rId2", "worksheet", "worksheets/sheet2.xml")]));
            WriteXml(archive, "xl/worksheets/sheet1.xml", xmlBudget, xml => Worksheet(xml,
                new[] { Headers(report, language) }.Concat(Rows(report, ct)), report.Columns.Count, report.Rows.Count + 1, language, true, ct));
            var details = Details(report, language).ToArray();
            WriteXml(archive, "xl/worksheets/sheet2.xml", xmlBudget, xml => Worksheet(xml,
                details, 2, details.Length, language, false, ct));
        }
        return output.ToArray();
    }

    private static void WriteXml(ZipArchive archive, string name, ExportByteBudget budget, Action<XmlWriter> write)
    {
        using var entry = archive.CreateEntry(name, CompressionLevel.Fastest).Open();
        using var bounded = new ExportBudgetStream(entry, budget);
        using var xml = XmlWriter.Create(bounded, new XmlWriterSettings
        {
            Encoding = new UTF8Encoding(false, true), CloseOutput = false, NewLineHandling = NewLineHandling.Entitize
        });
        xml.WriteStartDocument();
        write(xml);
        xml.WriteEndDocument();
    }

    private static void ContentTypes(XmlWriter xml)
    {
        xml.WriteStartElement("Types", ContentTypesNs);
        Type("Default", "Extension", "rels", "application/vnd.openxmlformats-package.relationships+xml");
        Type("Default", "Extension", "xml", "application/xml");
        Type("Override", "PartName", "/xl/workbook.xml", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml");
        for (var i = 1; i <= 2; i++)
            Type("Override", "PartName", $"/xl/worksheets/sheet{i}.xml", "application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml");
        xml.WriteEndElement();
        void Type(string element, string key, string value, string contentType)
        {
            xml.WriteStartElement(element, ContentTypesNs);
            xml.WriteAttributeString(key, value);
            xml.WriteAttributeString("ContentType", contentType);
            xml.WriteEndElement();
        }
    }

    private static void Relationships(XmlWriter xml, (string Id, string Type, string Target)[] relationships)
    {
        xml.WriteStartElement("Relationships", PackageRelationsNs);
        foreach (var relation in relationships)
        {
            xml.WriteStartElement("Relationship", PackageRelationsNs);
            xml.WriteAttributeString("Id", relation.Id);
            xml.WriteAttributeString("Type", DocumentRelationsNs + "/" + relation.Type);
            xml.WriteAttributeString("Target", relation.Target);
            xml.WriteEndElement();
        }
        xml.WriteEndElement();
    }

    private static void Workbook(XmlWriter xml, string language)
    {
        xml.WriteStartElement("workbook", SpreadsheetNs);
        xml.WriteAttributeString("xmlns", "r", null, DocumentRelationsNs);
        xml.WriteStartElement("bookViews", SpreadsheetNs);
        xml.WriteStartElement("workbookView", SpreadsheetNs);
        xml.WriteAttributeString("activeTab", "0");
        xml.WriteEndElement();
        xml.WriteEndElement();
        xml.WriteStartElement("sheets", SpreadsheetNs);
        Sheet(language == "fa" ? "گزارش" : "Report", "1", "rId1");
        Sheet(language == "fa" ? "اطلاعات خروجی" : "Details", "2", "rId2");
        xml.WriteEndElement();
        xml.WriteEndElement();
        void Sheet(string name, string id, string relationship)
        {
            xml.WriteStartElement("sheet", SpreadsheetNs);
            xml.WriteAttributeString("name", name);
            xml.WriteAttributeString("sheetId", id);
            xml.WriteAttributeString("r", "id", DocumentRelationsNs, relationship);
            xml.WriteEndElement();
        }
    }

    private static void Worksheet(XmlWriter xml, IEnumerable<ExportCell[]> rows, int columns, int rowCount,
        string language, bool report, CancellationToken ct)
    {
        var range = $"A1:{ColumnName(columns - 1)}{rowCount.ToString(CultureInfo.InvariantCulture)}";
        xml.WriteStartElement("worksheet", SpreadsheetNs);
        xml.WriteStartElement("dimension", SpreadsheetNs);
        xml.WriteAttributeString("ref", range);
        xml.WriteEndElement();
        xml.WriteStartElement("sheetViews", SpreadsheetNs);
        xml.WriteStartElement("sheetView", SpreadsheetNs);
        xml.WriteAttributeString("workbookViewId", "0");
        xml.WriteAttributeString("rightToLeft", language == "fa" ? "1" : "0");
        xml.WriteStartElement("pane", SpreadsheetNs);
        xml.WriteAttributeString("ySplit", "1");
        xml.WriteAttributeString("topLeftCell", "A2");
        xml.WriteAttributeString("activePane", "bottomLeft");
        xml.WriteAttributeString("state", "frozen");
        xml.WriteEndElement();
        xml.WriteStartElement("selection", SpreadsheetNs);
        xml.WriteAttributeString("pane", "bottomLeft");
        xml.WriteAttributeString("activeCell", "A2");
        xml.WriteAttributeString("sqref", "A2");
        xml.WriteEndElement();
        xml.WriteEndElement();
        xml.WriteEndElement();
        xml.WriteStartElement("sheetFormatPr", SpreadsheetNs);
        xml.WriteAttributeString("defaultRowHeight", "18");
        xml.WriteEndElement();
        xml.WriteStartElement("cols", SpreadsheetNs);
        for (var i = 0; i < columns; i++)
        {
            xml.WriteStartElement("col", SpreadsheetNs);
            var index = (i + 1).ToString(CultureInfo.InvariantCulture);
            xml.WriteAttributeString("min", index);
            xml.WriteAttributeString("max", index);
            xml.WriteAttributeString("width", !report && i == 1 ? "88" : "26");
            xml.WriteAttributeString("customWidth", "1");
            xml.WriteEndElement();
        }
        xml.WriteEndElement();
        xml.WriteStartElement("sheetData", SpreadsheetNs);
        var number = 0;
        foreach (var row in rows)
        {
            ct.ThrowIfCancellationRequested();
            number++;
            xml.WriteStartElement("row", SpreadsheetNs);
            xml.WriteAttributeString("r", number.ToString(CultureInfo.InvariantCulture));
            for (var i = 0; i < row.Length; i++) WriteCell(xml, ColumnName(i) + number.ToString(CultureInfo.InvariantCulture), row[i]);
            xml.WriteEndElement();
        }
        xml.WriteEndElement();
        if (report)
        {
            xml.WriteStartElement("autoFilter", SpreadsheetNs);
            xml.WriteAttributeString("ref", range);
            xml.WriteEndElement();
        }
        xml.WriteEndElement();
    }

    private static void WriteCell(XmlWriter xml, string reference, ExportCell cell)
    {
        CheckText(cell.Value);
        xml.WriteStartElement("c", SpreadsheetNs);
        xml.WriteAttributeString("r", reference);
        if (cell.Number && ExcelNumber(cell.Value))
        {
            xml.WriteAttributeString("t", "n");
            xml.WriteElementString("v", SpreadsheetNs, cell.Value);
        }
        else
        {
            // Explicit inline text cannot become a formula, hyperlink or external workbook reference.
            xml.WriteAttributeString("t", "inlineStr");
            xml.WriteStartElement("is", SpreadsheetNs);
            xml.WriteStartElement("t", SpreadsheetNs);
            xml.WriteAttributeString("xml", "space", "http://www.w3.org/XML/1998/namespace", "preserve");
            xml.WriteString(OpenXmlText(cell.Value));
            xml.WriteEndElement();
            xml.WriteEndElement();
        }
        xml.WriteEndElement();
    }

    private static string OpenXmlText(string text)
    {
        var result = new StringBuilder(text.Length);
        for (var i = 0; i < text.Length; i++)
        {
            var character = text[i];
            if (char.IsHighSurrogate(character)) { result.Append(character).Append(text[++i]); continue; }
            if (character == '_' && i + 6 < text.Length && text[i + 1] is 'x' or 'X' && text[i + 6] == '_'
                && HexEscape(text, i))
                result.Append("_x005F_");
            else if (character == '\r' || !XmlConvert.IsXmlChar(character)
                || char.IsControl(character) && character is not ('\n' or '\t'))
                result.Append("_x").Append(((int)character).ToString("X4", CultureInfo.InvariantCulture)).Append('_');
            else result.Append(character);
        }
        return result.ToString();
    }

    private static bool HexEscape(string text, int start)
    {
        for (var offset = 2; offset < 6; offset++)
            if (!Uri.IsHexDigit(text[start + offset])) return false;
        return true;
    }

    private static string ColumnName(int index)
    {
        var result = "";
        do { result = (char)('A' + index % 26) + result; index = index / 26 - 1; } while (index >= 0);
        return result;
    }
}
