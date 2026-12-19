namespace Tarantula.Application.Reporting;

public sealed record BiLocalizedLabel(string Fa, string En);
public sealed record BiModelDimension(string Id, BiLocalizedLabel Label, string Type);
public sealed record BiModelMetric(string Id, BiLocalizedLabel Label, string Kind, string Unit,
    bool Additive, int DecimalPlaces, string Numerator, string? Denominator = null);
public sealed record BiSemanticModel(string Id, int Version, string Dataset, BiLocalizedLabel Label,
    IReadOnlyList<BiModelDimension> Dimensions, IReadOnlyList<BiModelMetric> Metrics, bool PastilOnly = false);
public sealed record BiSemanticCatalog(IReadOnlyList<BiSemanticModel> Models, int SchemaVersion = 1);
public sealed record BiMetricQuery(string Model, int Version, int Days, IReadOnlyList<string>? Dimensions,
    IReadOnlyList<string>? Metrics, IReadOnlyList<BiFilter>? Filters, string? SortBy = null, bool Descending = true, int Limit = 100);
public sealed record BiMetricRow(IReadOnlyDictionary<string, string> Dimensions, IReadOnlyDictionary<string, string?> Values);
public sealed record BiMetricReport(BiMetricQuery Query, IReadOnlyList<BiModelDimension> Dimensions,
    IReadOnlyList<BiModelMetric> Metrics, IReadOnlyList<BiMetricRow> Rows, BiQuerySpec SourceQuery,
    bool Truncated, DateTimeOffset GeneratedAt);

public static class BiSemanticDefinitions
{
    // Code-owned versions are immutable contracts. A formula/meaning change requires a new model version.
    public static IReadOnlyList<BiSemanticModel> Models { get; } =
    [
        Model("web_behavior", "events", new("رفتار وب", "Web behavior"),
        [
            Count("events", "تعداد رویداد", "Events", true),
            Count("users", "بازدیدکنندهٔ یکتا", "Distinct visitors", false),
            Count("sessions", "نشست یکتا", "Distinct sessions", false),
            Count("page_views", "بازدید صفحه", "Page views", true),
            Ratio("events_per_session", "رویداد به‌ازای نشست", "Events per session", "per_session", "events", "sessions"),
            Ratio("views_per_session", "بازدید صفحه به‌ازای نشست", "Page views per session", "per_session", "page_views", "sessions")
        ]),
        Model("product_commerce", "product_sales", new("خرید قطعی کالا", "Confirmed product sales"),
        [
            Count("orders", "سفارش یکتا", "Distinct orders", false),
            Count("units", "واحد کالای خریداری‌شده", "Purchased units", true),
            Ratio("units_per_order", "تعداد کالا به‌ازای سفارش", "Units per order", "per_order", "units", "orders")
        ]),
        Model("service_reservations", "service_bookings", new("رزرو قطعی خدمات", "Confirmed service bookings"),
        [Count("bookings", "رزرو یکتا", "Distinct bookings", false)])
    ];

    public static BiSemanticModel? Find(string? id) => Models.FirstOrDefault(model => model.Id == id);
    public static BiSemanticCatalog ForProject(string project) => new(Models.Where(model => !model.PastilOnly || project == "pastil").ToArray());

    private static BiModelMetric Count(string id, string fa, string en, bool additive) => new(id, new(fa, en), "count", "count", additive, 0, id);
    private static BiModelMetric Ratio(string id, string fa, string en, string unit, string numerator, string denominator) => new(id, new(fa, en), "ratio", unit, false, 4, numerator, denominator);
    private static BiSemanticModel Model(string id, string dataset, BiLocalizedLabel label, BiModelMetric[] metrics)
    {
        var source = BiCatalogDefinitions.Find(dataset)!;
        return new(id, 1, dataset, label, source.Dimensions.Select(dimension => new BiModelDimension(dimension.Id,
            new(dimension.Label, dimension.Id switch
            {
                "day" => "Date", "event" => "Event", "page" => "Page", "referrer" => "Referrer", "country" => "Country",
                "product" => "Product", "kind" => "Vendor type", "vendor" => "Vendor", "service" => "Service", "package" => "Package", _ => dimension.Id
            }), dimension.Type)).ToArray(), metrics, source.PastilOnly);
    }
}
