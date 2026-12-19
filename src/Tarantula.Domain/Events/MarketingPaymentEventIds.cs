using System.Globalization;
namespace Tarantula.Domain.Events;
public static class MarketingPaymentEventIds
{
    public static string? TryParse(string? value)
    {
        if(string.IsNullOrEmpty(value)||value.Length>19||value[0]=='0')return null;
        foreach(var c in value)if(c<'0'||c>'9')return null;
        return long.TryParse(value,NumberStyles.None,CultureInfo.InvariantCulture,out var id)&&id>0?value:null;
    }
}
