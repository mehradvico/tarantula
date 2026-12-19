using System.Text.RegularExpressions;
using Tarantula.Domain.Events;
namespace Tarantula.Application.Growth;

public sealed record GrowthMeasureSpec(string Kind,string Key,long Revision,string Goal,IReadOnlyList<string> Variants,DateTimeOffset Since,DateTimeOffset? EndsAt,int Days=30,int WindowHours=24);
public sealed record GrowthMeasureRow(string Variant,long Subjects,long Conversions,long Immature,long Contaminated);
public sealed record GrowthMeasureData(bool Available,IReadOnlyList<GrowthMeasureRow> Rows);
public sealed record GrowthMeasureReport(GrowthMeasureSpec Spec,IReadOnlyList<GrowthMeasureRow> Rows,DateTimeOffset GeneratedAt);
public interface IGrowthMeasureReader{Task<GrowthMeasureData> ReadAsync(string project,GrowthMeasureSpec spec,DateTimeOffset at,CancellationToken ct);}
public static partial class GrowthMeasureRules
{
    [GeneratedRegex(@"\A[A-Za-z][A-Za-z0-9_.-]{0,63}\z",RegexOptions.CultureInvariant)]
    private static partial Regex KeyPattern();
    public static bool Valid(GrowthMeasureSpec? spec,DateTimeOffset at)=>spec is not null
        && spec.Kind is "experiment" or "message" && KeyPattern().IsMatch(spec.Key??"") && spec.Revision is >0 and <=9007199254740991
        && EventName.TryCreate(spec.Goal,out _) && spec.Goal is not "$heartbeat" and not "$page_engagement" and not "experiment_exposure" and not "in_app_impression" and not "in_app_click" and not "in_app_dismiss"
        && spec.Days is 7 or 30 or 90 && spec.WindowHours is >=1 and <=168
        && spec.Variants is {Count:>=1 and <=4} && spec.Variants.All(value=>value is not null&&KeyPattern().IsMatch(value)) && spec.Variants.Distinct(StringComparer.Ordinal).Count()==spec.Variants.Count
        && (spec.Kind!="message"||spec.Variants.SequenceEqual(["message"]))
        && spec.Since<=at && spec.Since>=new DateTimeOffset(2000,1,1,0,0,0,TimeSpan.Zero) && (spec.EndsAt is null||spec.EndsAt>spec.Since);
}
