namespace Tarantula.Application.Reporting;

public sealed record BiField(string Id,string Label,string Type);
public sealed record BiDataset(string Id,string Label,string Description,IReadOnlyList<BiField> Dimensions,IReadOnlyList<BiField> Measures,bool PastilOnly=false);
public sealed record BiCatalog(IReadOnlyList<BiDataset> Datasets,int SchemaVersion=1);
public sealed record BiFilter(string Field,string Operator,string Value);
public sealed record BiQuerySpec(string Dataset,int Days,IReadOnlyList<string>? Dimensions,IReadOnlyList<string>? Measures,
    IReadOnlyList<BiFilter>? Filters,string? SortBy=null,bool Descending=true,int Limit=100,string? From=null,string? To=null,string? GroupBy=null);
public sealed record BiRow(IReadOnlyDictionary<string,string> Dimensions,IReadOnlyDictionary<string,long> Measures);
public sealed record BiReportData(bool Available,IReadOnlyList<BiRow> Rows,bool Truncated);
public interface IBiReportReader
{
    Task<BiReportData> ReadAsync(string project,BiQuerySpec spec,DateTimeOffset at,CancellationToken cancellationToken);
}
public sealed record BiReport(BiQuerySpec Query,IReadOnlyList<BiField> Columns,IReadOnlyList<BiRow> Rows,bool Truncated,DateTimeOffset GeneratedAt);

public static class BiCatalogDefinitions
{
    private static BiField Dim(string id,string label,string type="text")=>new(id,label,type);
    private static BiField Measure(string id,string label)=>new(id,label,"number");
    public static IReadOnlyList<BiDataset> Datasets {get;} = [
        new("events","رویدادهای وب","شمارش مستقیم رخدادهای ثبت‌شده، به‌جز heartbeat؛ شمار یکتای گروه‌ها را جمع نکنید.",
            [Dim("day","تاریخ","date"),Dim("event","نام رویداد"),Dim("page","صفحه","path"),Dim("referrer","دامنهٔ ارجاع"),Dim("country","کشور")],
            [Measure("events","تعداد رویداد"),Measure("users","بازدیدکنندهٔ یکتا"),Measure("sessions","نشست یکتا"),Measure("page_views","بازدید صفحه")]),
        new("product_sales","خرید قطعی کالا","اقلام فعلیِ سفارش پرداخت‌شده و لغونشده؛ فقط Vendor واجد شرط. شمار سفارش یکتای گروه‌ها قابل جمع نیست.",
            [Dim("day","تاریخ پرداخت","date"),Dim("product","کالا")],
            [Measure("orders","سفارش یکتا"),Measure("units","واحد کالای خریداری‌شده")],true),
        new("service_bookings","رزرو قطعی خدمات","رزرو پرداخت‌شده و لغونشدهٔ Vendor واجد شرط؛ زمان، تاریخ ایجاد رزرو است و تعداد از شناسهٔ مرکب نوع/رزرو محاسبه می‌شود.",
            [Dim("day","تاریخ ایجاد","date"),Dim("kind","نوع نمایندگی"),Dim("vendor","نمایندگی"),Dim("service","خدمت"),Dim("package","بسته")],
            [Measure("bookings","رزرو یکتا")],true)
    ];
    public static BiDataset? Find(string? id)=>Datasets.FirstOrDefault(dataset=>dataset.Id==id);
    public static BiCatalog ForProject(string project)=>new(Datasets.Where(source=>!source.PastilOnly||project=="pastil").ToArray());
}

