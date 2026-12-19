using Tarantula.Application.Abstractions;
using Tarantula.Application.Common;

namespace Tarantula.Application.Journeys;

public sealed record GetProductAnalyticsQuery(string ReadKey, int Hours);
public sealed record UsageSegment(string Key, int Purchasing, int NonPurchasing);
public sealed record AnalyticsCount(string Key, int Sessions);
public sealed record ProductBucket(DateTimeOffset Start, int Sessions, int Checkouts, int Purchases);
public sealed record CampaignPerformance(string Source, string Medium, string Campaign, int Sessions, int Purchases);
public sealed record BookingAnalytics(
    int PaidBookings, int PaymentStarts, int CompletedPayments, int PendingPayments,
    IReadOnlyList<AnalyticsCount> Funnel, IReadOnlyList<AnalyticsCount> Outcomes, IReadOnlyList<AnalyticsCount> PrePaymentIssues);
public sealed record ProductAnalytics(
    DateTimeOffset From, DateTimeOffset Until, int Sessions, int Purchases, int Checkouts, int CheckoutPurchases,
    int PendingCheckouts, IReadOnlyList<AnalyticsCount> Funnel, IReadOnlyList<AnalyticsCount> CheckoutOutcomes,
    IReadOnlyList<UsageSegment> Features, IReadOnlyList<ProductBucket> Timeline, IReadOnlyList<AnalyticsCount> Countries,
    IReadOnlyList<CampaignPerformance> Campaigns, int TaggedSessions,
    IReadOnlyList<AnalyticsCount> PreCheckoutIssues, BookingAnalytics Booking);

public sealed class GetProductAnalyticsHandler(
    IProjectRegistry projects, IJourneyEventReader events, TimeProvider clock)
    : IQueryHandler<GetProductAnalyticsQuery, ProductAnalytics>
{
    public async Task<Result<ProductAnalytics>> HandleAsync(GetProductAnalyticsQuery query, CancellationToken cancellationToken)
    {
        var project = await projects.FindByReadKeyAsync(query.ReadKey, cancellationToken);
        if (project is null)
        {
            return Result<ProductAnalytics>.Failure(ErrorKind.Unauthorized, "unknown_read_key", "Unknown read key.");
        }

        if (query.Hours is < 1 or > 720)
        {
            return Result<ProductAnalytics>.Failure(ErrorKind.Validation, "invalid_hours", "Hours must be between 1 and 720.");
        }

        var until = clock.GetUtcNow();
        var from = until.AddHours(-query.Hours);
        var analytics = new ProductSessionAnalysis(from, until, query.Hours <= 24 ? TimeSpan.FromHours(1) : TimeSpan.FromDays(1));
        var count = 0;
        await foreach (var row in events.ReadProductAsync(project.Id, from, until, GetJourneyHandler.EventLimit + 1, cancellationToken))
        {
            if (++count > GetJourneyHandler.EventLimit)
            {
                return Result<ProductAnalytics>.Failure(ErrorKind.TooLarge, "journey_event_limit", "Choose a shorter period.");
            }

            analytics.Add(row);
        }

        return Result<ProductAnalytics>.Success(analytics.Complete());
    }
}
