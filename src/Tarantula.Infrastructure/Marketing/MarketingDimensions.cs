using System.Text;
using System.Text.RegularExpressions;
namespace Tarantula.Infrastructure.Marketing;
/// <summary>Non-personal presentation dimensions; raw user agents and contact-like campaign tags never leave the adapter.</summary>
public static class MarketingDimensions
{
    /// <summary>Matches GrowthEventSanitizer's public experiment/variant key and revision schema.</summary>
    public static (string? Experiment,string? Variant,long? Revision) ExperimentExposure(string? eventName,string? experiment,string? variant,long revision)
    {
        static bool Key(string? value) => value is not null && value is not ("constructor" or "prototype" or "__proto__")
            && Regex.IsMatch(value,@"\A[A-Za-z][A-Za-z0-9_.-]{0,63}\z",RegexOptions.CultureInvariant);
        return eventName=="experiment_exposure" && Key(experiment) && Key(variant) && revision is >=1 and <=9007199254740991
            ? (experiment,variant,revision) : (null,null,null);
    }

    public static string? CampaignTag(string? value) => string.IsNullOrWhiteSpace(value) || value.Length>120 ||
        !Regex.IsMatch(value,@"^[\p{L}\p{N}_.() /+-]+$") || Regex.IsMatch(value,@"\p{Nd}{7,}|(?:\p{Nd}[ ()+./-]*){10,}") ? null : value;

    /// <summary>Allowlisted public route templates only; never expose dynamic IDs or private pages.</summary>
    public static string? Page(string? value)
    {
        if (!Uri.TryCreate(value,UriKind.Absolute,out var uri) || uri.Scheme is not ("http" or "https")) return null;
        var path=uri.AbsolutePath.TrimEnd('/');
        if(path.Length==0)return "/";
        if(path is "/shop" or "/stores" or "/clinics" or "/groomers" or "/coaches" or "/schools" or "/pansions"
            or "/store/basket" or "/store/basket/invoice" or "/payment" or "/consultations/buy")return path;
        if(Regex.IsMatch(path,@"\A/store/products/[0-9]{1,20}\z"))return "/store/products/:id";
        if(Regex.IsMatch(path,@"\A/(clinic|coach|groomer|school|pansion)/(?:finalize-center-reserve|finalize-reserve)-[0-9]{1,20}\z"))
            return Regex.Replace(path,@"-[0-9]+\z","-:id");
        if(Regex.IsMatch(path,@"\A/(clinic|coach|groomer|school|pansion)/(?:center|clinic|coach|groomer|school|pansion)-[0-9]{1,20}\z"))
            return Regex.Replace(path,@"-[0-9]+\z","-:id");
        return null;
    }

    public static string Device(string? userAgent)
    {
        if (string.IsNullOrWhiteSpace(userAgent) || userAgent.Length>2048) return "unknown";
        var value=userAgent.ToLowerInvariant();
        if (value.Contains("bot") || value.Contains("crawler") || value.Contains("spider")) return "unknown";
        if (value.Contains("ipad") || value.Contains("tablet") || value.Contains("kindle") || value.Contains("silk/") ||
            value.Contains("android") && !value.Contains("mobile")) return "tablet";
        if (value.Contains("iphone") || value.Contains("ipod") || value.Contains("windows phone") ||
            value.Contains("android") && value.Contains("mobile")) return "mobile";
        if (value.Contains("windows nt") || value.Contains("macintosh") || value.Contains("x11")) return "desktop";
        return "unknown";
    }

    /// <summary>Only public Vendor city reference names qualify; never a User's location or address.</summary>
    public static string? VendorCity(string? name)
    {
        if (string.IsNullOrWhiteSpace(name)) return null;
        var value=name.Trim().Normalize(NormalizationForm.FormC);
        return Regex.IsMatch(value,@"^[\p{L}\p{M} \u200c-]{1,80}$") ? value : null;
    }
}
