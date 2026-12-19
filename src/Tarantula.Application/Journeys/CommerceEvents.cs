namespace Tarantula.Application.Journeys;

internal static class CommerceEvents
{
    public static string CanonicalName(string name) => name switch
    {
        "checkout_started" => "begin_checkout",
        "booking_payment_start" or "begin_booking_payment" => "booking_payment_started",
        _ => name
    };

    public static readonly string[] PurchaseStages = ["view_item", "add_to_cart", "begin_checkout", "purchase"];
    public static readonly string[] BookingStages =
        ["view_service", "booking_started", "booking_slot_selected", "booking_payment_started", "booking_paid"];
}
