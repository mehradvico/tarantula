using System.Globalization;
using Tarantula.Application.Abstractions;
using Tarantula.Application.Common;
namespace Tarantula.Application.Analytics;
public sealed record GetMarketingAnalyticsQuery(string ReadKey, string? From, string? To);
public sealed record MarketingSource(string Id, bool Available, DateTimeOffset? LastUpdatedAt, string? Error);
public sealed record MarketingConversion(string Id, string Type, string PaymentId, DateTimeOffset PaidAt,
    string? UserKey, string? SessionId, string? AnonymousId, string? Source, string? Medium, string? Campaign,
    string? Content, string? Term, string? LandingPage, string? Device, string? City, string? VendorKind,
    string? VendorId, string? ProductId, string? ServiceId, string Status, DateTimeOffset? CompletedAt,
    DateTimeOffset? CancelledAt, decimal? Gross, decimal? Discount, decimal? Refund, decimal? NetRevenue,
    decimal? DirectCost, decimal? DeliveryCost, decimal? PaymentCost, decimal? VendorShare,
    decimal? Contribution, DateTimeOffset? FirstPaidAt, string? OrderId = null, string? BookingId = null,
    DateTimeOffset? FirstObservedPaidAt = null);
public sealed record MarketingSession(string Id, string? AnonymousId, DateTimeOffset StartedAt, string? Source,
    string? Medium, string? Campaign, string? Content, string? Term, string? LandingPage, string? Device, string? City,
    string? UserKey = null);
public sealed record MarketingEvent(string Id, string SessionId, DateTimeOffset OccurredAt, string Name,
    string? VendorId, string? ProductId, string? ServiceId,
    string? Experiment = null, string? Variant = null, long? Revision = null, string? PaymentId = null, string? Page = null, string? Device = null);
public sealed record MarketingData(IReadOnlyList<MarketingSource> Sources, IReadOnlyList<MarketingConversion> Conversions,
    IReadOnlyList<MarketingSession> Sessions, IReadOnlyList<MarketingEvent> Events, bool Truncated);
public sealed record MarketingReport(string From, string To, string TimeZone, string Currency, DateTimeOffset GeneratedAt,
    IReadOnlyList<MarketingSource> Sources, IReadOnlyList<MarketingConversion> Conversions,
    IReadOnlyList<MarketingSession> Sessions, IReadOnlyList<MarketingEvent> Events, bool Truncated);
public sealed class GetMarketingAnalyticsHandler(IProjectRegistry projects, IMarketingAnalyticsReader reader, TimeProvider time)
    : IQueryHandler<GetMarketingAnalyticsQuery, MarketingReport>
{
    public async Task<Result<MarketingReport>> HandleAsync(GetMarketingAnalyticsQuery query, CancellationToken cancellationToken)
    {
        var project = await projects.FindByReadKeyAsync(query.ReadKey, cancellationToken);
        if (project is null) return Result<MarketingReport>.Failure(ErrorKind.Unauthorized, "unknown_read_key", "Unknown read key.");
        if (!DateOnly.TryParseExact(query.From, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var from)
            || !DateOnly.TryParseExact(query.To, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var to)
            || to < from || to.DayNumber - from.DayNumber >= 366 || to == DateOnly.MaxValue)
            return Result<MarketingReport>.Failure(ErrorKind.Validation, "invalid_date_range", "from/to must be inclusive ISO dates spanning at most 366 days.");
        var zone = TimeZoneInfo.FindSystemTimeZoneById("Asia/Tehran");
        var start = new DateTimeOffset(TimeZoneInfo.ConvertTimeToUtc(from.ToDateTime(TimeOnly.MinValue), zone));
        var end = new DateTimeOffset(TimeZoneInfo.ConvertTimeToUtc(to.AddDays(1).ToDateTime(TimeOnly.MinValue), zone));
        var data = await reader.GetAsync(project.Id, start, end, cancellationToken);
        return Result<MarketingReport>.Success(new(from.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
            to.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture), "Asia/Tehran", "IRT", time.GetUtcNow(),
            data.Sources, data.Conversions, data.Sessions, data.Events, data.Truncated));
    }
}
