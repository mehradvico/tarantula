using System.Text.Json;
using System.Text.RegularExpressions;
namespace Tarantula.Domain.Events;
public static partial class GrowthEventSanitizer
{
    [GeneratedRegex(@"\A[A-Za-z][A-Za-z0-9_.-]{0,63}\z",RegexOptions.CultureInvariant)]private static partial Regex KeyPattern();
    public static TrackedEvent? Sanitize(TrackedEvent source)
    {
        var experiment=source.Name.Value=="experiment_exposure";if(!experiment&&source.Name.Value is not ("in_app_impression" or "in_app_click" or "in_app_dismiss"))return source;
        if(source.Consent is not (ConsentLevel.Analytics or ConsentLevel.Full))return null;
        try{using var document=JsonDocument.Parse(source.PropertiesJson);var root=document.RootElement;if(root.ValueKind!=JsonValueKind.Object)return null;string? Text(string key)=>root.TryGetProperty(key,out var value)&&value.ValueKind==JsonValueKind.String?value.GetString():null;var id=Text(experiment?"experiment":"message");var variant=experiment?Text("variant"):null;if(id is null||!KeyPattern().IsMatch(id)||id is "constructor" or "prototype" or "__proto__"||experiment&&(variant is null||!KeyPattern().IsMatch(variant)||variant is "constructor" or "prototype" or "__proto__")||!root.TryGetProperty("revision",out var revision)||revision.ValueKind!=JsonValueKind.Number||!revision.TryGetInt64(out var number)||number is <1 or >9007199254740991)return null;
            var properties=new Dictionary<string,object>{{experiment?"experiment":"message",id},{"revision",number}};if(experiment)properties["variant"]=variant!;return source with{PropertiesJson=JsonSerializer.Serialize(properties),UserId=null,VendorId=null,UserAgent=null,Url=null,Referrer=null};}
        catch(JsonException){return null;}catch(InvalidOperationException){return null;}
    }
}
