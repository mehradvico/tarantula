using Tarantula.Application.Abstractions;
using System.Text.RegularExpressions;

namespace Tarantula.Application.Journeys;

internal sealed partial class ProductSessionAnalysis(DateTimeOffset from, DateTimeOffset until, TimeSpan bucket)
{
    private static readonly Dictionary<string, string> Feedback = new(StringComparer.Ordinal)
    {
        ["checkout_feedback_shipping_cost"] = "shipping_cost",
        ["checkout_feedback_price"] = "price",
        ["checkout_feedback_delivery_time"] = "delivery_time",
        ["checkout_feedback_payment_method"] = "payment_method",
        ["checkout_feedback_changed_mind"] = "changed_mind",
        ["checkout_feedback_other_feedback"] = "other_feedback",
    };
    private static readonly KeyValuePair<string, string[]>[] Features =
    [
        new("search", ["search", "view_search_results"]),
        new("product", ["view_item"]),
        new("cart", ["add_to_cart", "view_cart"]),
        new("wishlist", ["add_to_wishlist"]),
        new("service", ["view_service", "booking_started", "booking_slot_selected", "booking_payment_started", "booking_paid"]),
        new("checkout", ["begin_checkout"]),
    ];

    private readonly Dictionary<string, int> _countries = new(StringComparer.Ordinal);
    private readonly Dictionary<CampaignTouch, (int Sessions, int Purchases)> _campaigns = [];
    private readonly Dictionary<int, ProductBucket> _timeline = [];
    private readonly ConversionTotals _purchase = new(CommerceEvents.PurchaseStages);
    private readonly ConversionTotals _booking = new(CommerceEvents.BookingStages);
    private readonly int[] _purchaseUsage = new int[Features.Length];
    private readonly int[] _otherUsage = new int[Features.Length];
    private Session? _session;
    private int _sessions;

    public void Add(JourneyEvent row)
    {
        var key = (row.SessionId, row.AnonymousId);
        if (_session is null || _session.Key != key)
        {
            FinishSession();
            _session = new Session(key);
        }

        var session = _session;
        session.LastActivity = row.SessionLastActivity ?? row.OccurredAt;
        session.Country ??= row.Country is { Length: 2 } country && country.All(char.IsAsciiLetter) ? country.ToUpperInvariant() : null;

        var name = CommerceEvents.CanonicalName(row.Name);
        session.Purchase.ObserveStage(name, row.OccurredAt);
        session.Booking.ObserveStage(name, row.OccurredAt);
        var observed = ObserveCommerceEvidence(session, name, row.OccurredAt) || name is "$pageview" or "purchase";
        if (name is ("$campaign" or "$pageview") && row.Campaign is { } campaign
            && CampaignLabel(campaign.Source) is { Length: > 0 } source)
        {
            session.Campaign ??= new CampaignTouch(source, CampaignLabel(campaign.Medium), CampaignLabel(campaign.Campaign));
            observed = true;
        }
        for (var index = 0; index < Features.Length; index++)
        {
            if (Features[index].Value.Contains(name, StringComparer.Ordinal))
            {
                session.Features[index] = true;
                observed = true;
            }
        }

        if (observed)
        {
            session.StartedAt ??= row.OccurredAt;
        }

        if (name == "purchase") session.PurchaseAfterCampaign |= session.Campaign is not null;
    }

    private static bool ObserveCommerceEvidence(Session session, string name, DateTimeOffset at)
    {
        var purchase = session.Purchase;
        var booking = session.Booking;
        switch (name)
        {
            case "view_item_failed": purchase.ObserveIssue(name, "view_item"); return true;
            case "add_to_cart_failed": purchase.ObserveIssue(name, "add_to_cart"); return true;
            case "view_service_failed": booking.ObserveIssue(name, "view_service"); return true;
            case "booking_start_failed": booking.ObserveIssue(name, "booking_started"); return true;
            case "booking_slot_failed": booking.ObserveIssue(name, "booking_slot_selected"); return true;
            case "booking_failed":
                if (booking.IsPaymentActive(at)) booking.ObserveEvidence(PaymentEvidence.CheckoutFailure);
                else booking.ObserveIssue(name, "booking_payment_started");
                return true;
            case "booking_payment_failed" when booking.IsPaymentActive(at):
                booking.ObserveEvidence(PaymentEvidence.PaymentFailure);
                return true;
            case "checkout_failed" or "purchase_failed" when purchase.IsPaymentActive(at):
                purchase.ObserveEvidence(PaymentEvidence.CheckoutFailure);
                return true;
        }

        if (Feedback.TryGetValue(name, out var feedback) && purchase.IsPaymentActive(at))
        {
            purchase.Feedback = feedback;
        }

        var evidence = name switch
        {
            "payment_failed" => PaymentEvidence.PaymentFailure,
            "checkout_outcome_unknown" => PaymentEvidence.OutcomeUnknown,
            "$error" or "$javascript_error" or "$unhandled_rejection" or "api_error" => PaymentEvidence.TechnicalError,
            _ => PaymentEvidence.None
        };
        if (evidence == PaymentEvidence.None) return false;

        var purchaseAt = purchase.IsPaymentActive(at) ? purchase.PaymentStartedAt : null;
        var bookingAt = booking.IsPaymentActive(at) ? booking.PaymentStartedAt : null;
        if (purchaseAt is not null && (bookingAt is null || purchaseAt > bookingAt)) purchase.ObserveEvidence(evidence);
        if (bookingAt is not null && (purchaseAt is null || bookingAt > purchaseAt)) booking.ObserveEvidence(evidence);
        return false;
    }

    public ProductAnalytics Complete()
    {
        FinishSession();
        var timeline = Enumerable.Range(0, (int)Math.Ceiling((until - from).Ticks / (double)bucket.Ticks))
            .Select(index => _timeline.GetValueOrDefault(index) ?? new ProductBucket(from.AddTicks(index * bucket.Ticks), 0, 0, 0))
            .ToArray();
        return new ProductAnalytics(from, until, _sessions, _purchase.Completions, _purchase.PaymentStarts,
            _purchase.CompletedPayments, _purchase.PendingPayments, _purchase.Funnel, _purchase.Outcomes,
            Features.Select((feature, index) => new UsageSegment(feature.Key, _purchaseUsage[index], _otherUsage[index])).ToArray(),
            timeline,
            _countries.OrderByDescending(row => row.Value).ThenBy(row => row.Key, StringComparer.Ordinal)
                .Select(row => new AnalyticsCount(row.Key, row.Value)).ToArray(),
            _campaigns.OrderByDescending(row => row.Value.Sessions).ThenBy(row => row.Key.Source, StringComparer.Ordinal)
                .ThenBy(row => row.Key.Medium, StringComparer.Ordinal).ThenBy(row => row.Key.Campaign, StringComparer.Ordinal)
                .Take(100).Select(row => new CampaignPerformance(row.Key.Source, row.Key.Medium, row.Key.Campaign,
                    row.Value.Sessions, row.Value.Purchases)).ToArray(), _campaigns.Values.Sum(row => row.Sessions),
            _purchase.PrePaymentIssues, new BookingAnalytics(_booking.Completions, _booking.PaymentStarts,
                _booking.CompletedPayments, _booking.PendingPayments, _booking.Funnel, _booking.Outcomes, _booking.PrePaymentIssues));
    }

    private void FinishSession()
    {
        if (_session is not { StartedAt: { } start } session)
        {
            return;
        }

        _sessions++;
        var recent = session.LastActivity > until.AddMinutes(-30);
        _purchase.Add(session.Purchase, recent);
        _booking.Add(session.Booking, recent);
        if (session.Campaign is { } campaign)
        {
            var counts = _campaigns.GetValueOrDefault(campaign);
            _campaigns[campaign] = (counts.Sessions + 1, counts.Purchases + (session.PurchaseAfterCampaign ? 1 : 0));
        }
        var usage = session.Purchase.Completed ? _purchaseUsage : _otherUsage;
        for (var index = 0; index < usage.Length; index++)
        {
            if (session.Features[index]) usage[index]++;
        }

        var country = session.Country ?? "unknown";
        _countries[country] = _countries.GetValueOrDefault(country) + 1;
        var period = (int)((start - from).Ticks / bucket.Ticks);
        var row = _timeline.GetValueOrDefault(period) ?? new ProductBucket(from.AddTicks(period * bucket.Ticks), 0, 0, 0);
        _timeline[period] = row with
        {
            Sessions = row.Sessions + 1,
            Checkouts = row.Checkouts + (session.Purchase.PaymentStartedAt is not null ? 1 : 0),
            Purchases = row.Purchases + (session.Purchase.Completed ? 1 : 0),
        };
    }

    private static string CampaignLabel(string raw)
    {
        var value = raw.Trim();
        return value.Length is > 0 and <= 100 && PublicTag().IsMatch(value) && !PrivateNumber().IsMatch(value) ? value : "";
    }

    [GeneratedRegex(@"^[\p{L}\p{N} _./+\-]+$", RegexOptions.CultureInvariant)]
    private static partial Regex PublicTag();

    [GeneratedRegex(@"\d{6,}", RegexOptions.CultureInvariant)]
    private static partial Regex PrivateNumber();

    private sealed class Session((string SessionId, string AnonymousId) key)
    {
        public (string SessionId, string AnonymousId) Key { get; } = key;
        public bool[] Features { get; } = new bool[ProductSessionAnalysis.Features.Length];
        public DateTimeOffset? StartedAt;
        public DateTimeOffset LastActivity;
        public string? Country;
        public SessionConversion Purchase { get; } = new(CommerceEvents.PurchaseStages);
        public SessionConversion Booking { get; } = new(CommerceEvents.BookingStages);
        public CampaignTouch? Campaign;
        public bool PurchaseAfterCampaign;
    }
}
