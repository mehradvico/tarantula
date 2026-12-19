using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Tarantula.Application.Abstractions;

namespace Tarantula.Ingest.Api.Tests;

public sealed class ProductAnalyticsApiTests(CollectApiTests.Factory factory) : IClassFixture<CollectApiTests.Factory>
{
    [Fact]
    public async Task Reports_ordered_conversion_checkout_evidence_and_feature_use()
    {
        var now = DateTimeOffset.UtcNow;
        factory.Journey.Events =
        [
            Event("a", "$campaign", -101) with { Campaign = new("telegram", "social", "winter-sale") },
            Event("a", "view_item", -100),
            Event("a", "add_to_cart", -99),
            Event("a", "begin_checkout", -98),
            Event("a", "payment_failed", -97),
            Event("a", "purchase", -96),
            Event("a", "purchase", -95),
            Event("b", "begin_checkout", -80),
            Event("b", "payment_failed", -79),
            Event("b", "$javascript_error", -78),
            Event("c", "begin_checkout", -75) with { SessionLastActivity = now.AddMinutes(-5) },
            Event("d", "$heartbeat", -90),
            Event("e", "add_to_cart", -90),
            Event("e", "view_item", -89),
            Event("f", "begin_checkout", -90),
            Event("f", "checkout_failed", -89),
            Event("f", "checkout_feedback_shipping_cost", -88),
        ];
        using var client = factory.CreateClient();
        using var denied = await client.GetAsync("/v1/product-analytics?hours=24");
        Assert.Equal(HttpStatusCode.Unauthorized, denied.StatusCode);

        client.DefaultRequestHeaders.Add("X-Tarantula-Read-Key", "rk_dev_local_only_secret");
        using var response = await client.GetAsync("/v1/product-analytics?hours=24");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(5, body.GetProperty("sessions").GetInt32());
        Assert.Equal(1, body.GetProperty("purchases").GetInt32());
        Assert.Equal(4, body.GetProperty("checkouts").GetInt32());
        Assert.Equal(1, body.GetProperty("checkoutPurchases").GetInt32());
        Assert.Equal(1, body.GetProperty("pendingCheckouts").GetInt32());
        var funnel = body.GetProperty("funnel").EnumerateArray().Select(stage => stage.GetProperty("sessions").GetInt32());
        Assert.Equal([2, 1, 1, 1], funnel);
        var outcomes = body.GetProperty("checkoutOutcomes").EnumerateArray()
            .ToDictionary(row => row.GetProperty("key").GetString()!, row => row.GetProperty("sessions").GetInt32());
        Assert.Equal(2, outcomes.Count);
        Assert.Equal(1, outcomes["payment_failed"]);
        Assert.Equal(1, outcomes["shipping_cost"]);
        var cart = body.GetProperty("features").EnumerateArray().Single(row => row.GetProperty("key").GetString() == "cart");
        Assert.Equal(1, cart.GetProperty("purchasing").GetInt32());
        Assert.Equal(1, cart.GetProperty("nonPurchasing").GetInt32());
        Assert.Equal("IR", body.GetProperty("countries")[0].GetProperty("key").GetString());
        Assert.Equal(1, body.GetProperty("taggedSessions").GetInt32());
        var campaign = Assert.Single(body.GetProperty("campaigns").EnumerateArray());
        Assert.Equal("winter-sale", campaign.GetProperty("campaign").GetString());
        Assert.Equal(1, campaign.GetProperty("purchases").GetInt32());
        Assert.DoesNotContain("private-browser", body.GetRawText(), StringComparison.Ordinal);

        JourneyEvent Event(string id, string name, int minutes) => new(id, "private-browser", name, null, now.AddMinutes(minutes), "IR");
    }

    [Fact]
    public async Task Reports_booking_and_purchase_independently_with_strict_stage_order()
    {
        var now = DateTimeOffset.UtcNow;
        factory.Journey.Events =
        [
            Event("a", "view_service", -110), Event("a", "booking_started", -109),
            Event("a", "booking_slot_selected", -108), Event("a", "booking_payment_start", -107),
            Event("a", "booking_paid", -106), Event("a", "booking_paid", -105),
            Event("b", "checkout_started", -100), Event("b", "booking_payment_started", -99),
            Event("b", "checkout_outcome_unknown", -98),
            Event("c", "booking_started", -80), Event("c", "booking_slot_failed", -79),
            Event("d", "view_item", -70), Event("d", "add_to_cart", -70),
            Event("d", "checkout_started", -69), Event("d", "purchase", -68),
            Event("e", "begin_booking_payment", -10), Event("e", "$heartbeat", -5),
            Event("f", "add_to_cart_failed", -95), Event("f", "add_to_cart", -94),
            Event("g", "booking_started", -85), Event("g", "booking_slot_failed", -84),
            Event("g", "booking_slot_selected", -83),
            Event("h", "begin_checkout", -86), Event("h", "payment_failed", -85),
            Event("h", "begin_checkout", -84),
        ];
        using var client = factory.CreateClient();
        client.DefaultRequestHeaders.Add("X-Tarantula-Read-Key", "rk_dev_local_only_secret");
        var body = await client.GetFromJsonAsync<JsonElement>("/v1/product-analytics?hours=24");

        Assert.Equal([1, 0, 0, 0], Counts(body.GetProperty("funnel")));
        Assert.Equal(2, body.GetProperty("checkoutOutcomes")[0].GetProperty("sessions").GetInt32());
        Assert.Equal("no_signal", body.GetProperty("checkoutOutcomes")[0].GetProperty("key").GetString());
        Assert.Empty(body.GetProperty("preCheckoutIssues").EnumerateArray());
        var booking = body.GetProperty("booking");
        Assert.Equal([1, 1, 1, 1, 1], Counts(booking.GetProperty("funnel")));
        Assert.Equal(3, booking.GetProperty("paymentStarts").GetInt32());
        Assert.Equal(1, booking.GetProperty("completedPayments").GetInt32());
        Assert.Equal(1, booking.GetProperty("pendingPayments").GetInt32());
        Assert.Equal(1, booking.GetProperty("paidBookings").GetInt32());
        var outcome = Assert.Single(booking.GetProperty("outcomes").EnumerateArray());
        Assert.Equal("outcome_unknown", outcome.GetProperty("key").GetString());
        var issue = Assert.Single(booking.GetProperty("prePaymentIssues").EnumerateArray());
        Assert.Equal("booking_slot_failed", issue.GetProperty("key").GetString());
        Assert.Equal(1, issue.GetProperty("sessions").GetInt32());

        static IEnumerable<int> Counts(JsonElement rows) => rows.EnumerateArray().Select(row => row.GetProperty("sessions").GetInt32());
        JourneyEvent Event(string id, string name, int minutes) => new(id, "private-browser", name, null, now.AddMinutes(minutes));
    }

    [Fact]
    public async Task Sales_endpoint_reports_the_missing_connection()
    {
        using var client = factory.CreateClient();
        client.DefaultRequestHeaders.Add("X-Tarantula-Read-Key", "rk_dev_local_only_secret");
        using var response = await client.GetAsync("/v1/business/sales");
        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("business_not_connected", body.GetProperty("error").GetString());
    }
}
