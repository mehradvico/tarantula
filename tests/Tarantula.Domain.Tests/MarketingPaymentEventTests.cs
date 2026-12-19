using Tarantula.Domain.Events;
namespace Tarantula.Domain.Tests;
public class MarketingPaymentEventTests
{
    private static TrackedEvent Event(string name="purchase",string properties="{\"payment_id\":\"17\",\"value\":999,\"email\":\"person@example.com\"}")
    {
        EventName.TryCreate(name,out var parsed);return new(){Id=Guid.NewGuid(),ProjectId="p1",Name=parsed!,OccurredAt=DateTimeOffset.UtcNow,ReceivedAt=DateTimeOffset.UtcNow,AnonymousId="a_first",SessionId="s_first",Consent=ConsentLevel.Analytics,PropertiesJson=properties,Url="https://example.com/?paymentReceipt=17",Referrer="https://pay.example/callback/secret",UserAgent="ua"};
    }
    [Fact] public void Linked_event_is_sanitized_and_duplicate_delivery_is_scoped_to_the_same_project_anonymous_and_session_envelope()
    {
        var first=MarketingPaymentEventSanitizer.Sanitize(Event()),retry=MarketingPaymentEventSanitizer.Sanitize(Event());
        Assert.Equal(first.Id,retry.Id);Assert.Equal("{\"payment_id\":\"17\"}",first.PropertiesJson);Assert.Null(first.Url);Assert.Null(first.Referrer);Assert.Null(first.UserAgent);
        Assert.NotEqual(first.Id,MarketingPaymentEventSanitizer.Sanitize(Event() with{SessionId="s_other"}).Id);
        Assert.NotEqual(first.Id,MarketingPaymentEventSanitizer.Sanitize(Event() with{AnonymousId="a_other"}).Id);
        Assert.NotEqual(first.Id,MarketingPaymentEventSanitizer.Sanitize(Event() with{ProjectId="p2"}).Id);
        Assert.NotEqual(first.Id,MarketingPaymentEventSanitizer.Sanitize(Event("booking_paid")).Id);
    }
    [Fact] public void Missing_invalid_or_low_consent_payment_claims_cannot_become_exact_payment_links()
    {
        foreach(var value in new[]{"0","01","+17","9223372036854775808","person@example.com"})Assert.Equal("{}",MarketingPaymentEventSanitizer.Sanitize(Event(properties:"{\"payment_id\":\""+value+"\"}")).PropertiesJson);
        Assert.Equal("{}",MarketingPaymentEventSanitizer.Sanitize(Event(properties:"{\"payment_id\":17}")).PropertiesJson);
        Assert.Equal("{}",MarketingPaymentEventSanitizer.Sanitize(Event(properties:"{\"payment_id\":\"17\",\"payment_id\":\"18\"}")).PropertiesJson);
        Assert.Equal("{}",MarketingPaymentEventSanitizer.Sanitize(Event() with{Consent=ConsentLevel.Anonymous}).PropertiesJson);
        var legacy=Event(properties:"{\"item_id\":\"public-product\"}");Assert.Same(legacy,MarketingPaymentEventSanitizer.Sanitize(legacy));
        Assert.Equal("9223372036854775807",MarketingPaymentEventIds.TryParse("9223372036854775807"));Assert.Null(MarketingPaymentEventIds.TryParse("9223372036854775808"));
    }
}
