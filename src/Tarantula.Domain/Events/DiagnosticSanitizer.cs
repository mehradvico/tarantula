using System.Text.Json;
using System.Text.RegularExpressions;
namespace Tarantula.Domain.Events;
public static partial class DiagnosticSanitizer
{
    public static readonly IReadOnlyDictionary<string,string> Metrics=new Dictionary<string,string>(StringComparer.Ordinal)
    {
        ["navigation_duration"]="ms",["ttfb"]="ms",["dom_content_loaded"]="ms",["load"]="ms",["fcp"]="ms",["lcp"]="ms",["network_duration"]="ms",["cls"]="score"
    };
    private static readonly HashSet<string> ErrorTypes=new(StringComparer.Ordinal){"Error","TypeError","ReferenceError","SyntaxError","RangeError","URIError","EvalError","AggregateError","UnhandledRejection"};
    [GeneratedRegex(@"^[A-Za-z0-9][A-Za-z0-9._+\-]{0,63}\z",RegexOptions.CultureInvariant)]
    private static partial Regex VersionPattern();
    [GeneratedRegex(@"^/[A-Za-z0-9_./\-]{1,180}\.(?:js|mjs|wasm)\z",RegexOptions.CultureInvariant)]
    private static partial Regex ScriptPattern();
    public static bool IsDiagnostic(string name)=>name is "$error" or "$performance";
    public static string PageRoute(string? value)
    {
        if(value is null || value.Length>200)return "unknown";
        if(value is "/" or "/shop" or "/stores" or "/clinics" or "/groomers" or "/coaches" or "/schools" or "/pansions"
            or "/store/basket" or "/store/basket/invoice" or "/payment" or "/consultations/buy" or "/store/products/:id")return value;
        return Regex.IsMatch(value,@"\A/(clinic|coach|groomer|school|pansion)/(center|clinic|coach|groomer|school|pansion|finalize-center-reserve|finalize-reserve)-:id\z")?value:"unknown";
    }
    public static string DeviceClass(string? value)=>value is "mobile" or "tablet" or "desktop" ? value : "unknown";
    public static string Version(string? value)=>value is not null&&VersionPattern().IsMatch(value)?value:"unknown";
    public static string Script(string? value)
    {
        if(string.IsNullOrEmpty(value)||value.Length>2048||value.Any(char.IsControl)||value.Contains("..",StringComparison.Ordinal)||value.StartsWith("//",StringComparison.Ordinal))return "unknown";
        string path;
        if(Uri.TryCreate(value,UriKind.Absolute,out var uri)&&!value.StartsWith('/'))
        {if(uri.Scheme is not ("http" or "https"))return "unknown";path=uri.AbsolutePath;}
        else{var cut=value.IndexOfAny(['?','#']);path=cut<0?value:value[..cut];}
        return ScriptPattern().IsMatch(path)?path:"unknown";
    }
    public static TrackedEvent? Sanitize(TrackedEvent source)
    {
        if(!IsDiagnostic(source.Name.Value))return source;
        if(source.Consent is not (ConsentLevel.Analytics or ConsentLevel.Full))return null;
        try
        {
            using var document=JsonDocument.Parse(source.PropertiesJson);var root=document.RootElement;
            if(root.ValueKind!=JsonValueKind.Object)return null;
            string? Text(string key)=>root.TryGetProperty(key,out var value)&&value.ValueKind==JsonValueKind.String?value.GetString():null;
            object properties;
            var version=Version(Text("app_version"));
            if(source.Name.Value=="$error")
            {
                if(!root.TryGetProperty("line",out var line)||!line.TryGetInt32(out var lineValue)||lineValue<0||lineValue>10000000||!root.TryGetProperty("column",out var column)||!column.TryGetInt32(out var columnValue)||columnValue<0||columnValue>10000000)return null;
                var type=Text("error_type");var errorProperties=new Dictionary<string,object>{{"error_type",type is not null&&ErrorTypes.Contains(type)?type:"Error"},{"script_path",Script(Text("script_path"))},{"line",lineValue},{"column",columnValue},{"app_version",version}};
                if(root.TryGetProperty("page_route",out _))errorProperties["page_route"]=PageRoute(Text("page_route"));
                if(root.TryGetProperty("device_class",out _))errorProperties["device_class"]=DeviceClass(Text("device_class"));
                properties=errorProperties;
            }
            else
            {
                var metric=Text("metric");
                if(metric is null||!Metrics.TryGetValue(metric,out var unit)||!root.TryGetProperty("value",out var value)||value.ValueKind!=JsonValueKind.Number||!value.TryGetDouble(out var number)||!double.IsFinite(number)||number<0||number>(unit=="score"?100:3600000))return null;
                properties=new{metric,value=number,unit,app_version=version};
            }
            return source with{PropertiesJson=JsonSerializer.Serialize(properties),UserId=null,VendorId=null,UserAgent=null,Url=null,Referrer=null};
        }
        catch(JsonException){return null;}
        catch(InvalidOperationException){return null;}
    }
}
