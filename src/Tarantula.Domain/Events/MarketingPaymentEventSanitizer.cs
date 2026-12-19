using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
namespace Tarantula.Domain.Events;
/** A public client event is telemetry, never proof of a payment. Finance remains server-authoritative. */
public static class MarketingPaymentEventSanitizer
{
    public static TrackedEvent Sanitize(TrackedEvent source)
    {
        if(source.Name.Value is not ("purchase" or "booking_paid"))return source;
        if(source.Consent is not (ConsentLevel.Analytics or ConsentLevel.Full))return source with {PropertiesJson=TrackedEvent.EmptyProperties};
        try
        {
            using var json=JsonDocument.Parse(source.PropertiesJson);
            if(json.RootElement.ValueKind!=JsonValueKind.Object||!json.RootElement.TryGetProperty("payment_id",out var raw))return source;
            if(json.RootElement.EnumerateObject().Count(field=>field.Name=="payment_id")!=1)return source with {PropertiesJson=TrackedEvent.EmptyProperties};
            var id=raw.ValueKind==JsonValueKind.String?MarketingPaymentEventIds.TryParse(raw.GetString()):null;
            if(id is null)return source with {PropertiesJson=TrackedEvent.EmptyProperties};
            // Keep the received anonymous/session identity boundary. Guessing a numeric payment ID
            // from another device/session must not suppress the legitimate event in the collector.
            var bytes=SHA256.HashData(Encoding.UTF8.GetBytes(JsonSerializer.Serialize(new[]{"payment-event-v1",source.ProjectId,source.AnonymousId,source.SessionId,source.Name.Value,id})));
            return source with {Id=new Guid(bytes.AsSpan(0,16)),Url=null,Referrer=null,UserAgent=null,PropertiesJson=JsonSerializer.Serialize(new Dictionary<string,string>{{"payment_id",id}})};
        }
        catch(JsonException){return source with {PropertiesJson=TrackedEvent.EmptyProperties};}
    }
}


