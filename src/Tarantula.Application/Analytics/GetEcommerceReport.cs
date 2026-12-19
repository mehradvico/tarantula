using Tarantula.Application.Abstractions;
using Tarantula.Application.Common;

namespace Tarantula.Application.Analytics;

public sealed record GetEcommerceReportQuery(string ReadKey, int? Days);

public sealed record EcommerceReport(
    int Days,
    long ItemViews,
    long CartAdds,
    long Checkouts,
    long Purchases,
    long Refunds,
    long PurchasingSessions,
    IReadOnlyList<EcommerceRevenue> Revenue,
    IReadOnlyList<EcommerceItem> TopItems,
    VerifiedCommerceData? VerifiedCommerce, long Bookings = 0);

public sealed class GetEcommerceReportHandler(
    IProjectRegistry projects,
    IEcommerceReader reader,
    IVerifiedCommerceReader verifiedReader) : IQueryHandler<GetEcommerceReportQuery, EcommerceReport>
{
    public async Task<Result<EcommerceReport>> HandleAsync(GetEcommerceReportQuery query, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(query);
        var project = await projects.FindByReadKeyAsync(query.ReadKey, cancellationToken);
        if (project is null)
            return Result<EcommerceReport>.Failure(ErrorKind.Unauthorized, "unknown_read_key", "Unknown read key.");

        var days = query.Days ?? 7;
        if (days is not (7 or 30))
            return Result<EcommerceReport>.Failure(ErrorKind.Validation, "invalid_days", "days must be 7 or 30.");

        var data = await reader.GetAsync(project.Id, days, cancellationToken);
        var verified = project.Id == "pastil" ? await verifiedReader.GetAsync(days, cancellationToken) : null;
        return Result<EcommerceReport>.Success(new EcommerceReport(
            days, data.ItemViews, data.CartAdds, data.Checkouts, data.Purchases, data.Refunds,
            data.PurchasingSessions, data.Revenue, data.TopItems, verified, data.Bookings));
    }
}
