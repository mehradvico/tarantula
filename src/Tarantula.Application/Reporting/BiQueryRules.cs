using System.Globalization;

namespace Tarantula.Application.Reporting;

public static class BiQueryRules
{
    public static string? Validate(BiQuerySpec? spec)
    {
        if(spec is null||BiCatalogDefinitions.Find(spec.Dataset) is not {} source||spec.Days is not (7 or 30 or 90)||spec.Limit is <1 or >1000)return "invalid_bi_query";
        if(spec.GroupBy is not (null or "day" or "week" or "month"))return "invalid_bi_query";
        if(spec.From is not null||spec.To is not null)
        {
            if(!DateOnly.TryParseExact(spec.From,"yyyy-MM-dd",CultureInfo.InvariantCulture,DateTimeStyles.None,out var from)
                ||!DateOnly.TryParseExact(spec.To,"yyyy-MM-dd",CultureInfo.InvariantCulture,DateTimeStyles.None,out var to)
                ||to<from||to.DayNumber-from.DayNumber>365||to==DateOnly.MaxValue)return "invalid_bi_query";
        }
        var dimensions=spec.Dimensions??[];var measures=spec.Measures??[];var filters=spec.Filters??[];
        if(dimensions.Count>5||measures.Count is <1 or >4||filters.Count>5
            ||dimensions.Distinct(StringComparer.Ordinal).Count()!=dimensions.Count||measures.Distinct(StringComparer.Ordinal).Count()!=measures.Count
            ||dimensions.Any(id=>!source.Dimensions.Any(field=>field.Id==id))||measures.Any(id=>!source.Measures.Any(field=>field.Id==id)))return "invalid_bi_query";
        if(spec.SortBy is not null&&!dimensions.Contains(spec.SortBy)&&!measures.Contains(spec.SortBy))return "invalid_bi_query";
        foreach(var filter in filters)
        {
            if(filter is null||filter.Value is null||filter.Value.Length>200||filter.Value.Any(char.IsControl))return "invalid_bi_query";
            var dimension=source.Dimensions.FirstOrDefault(field=>field.Id==filter.Field);
            if(dimension is not null)
            {
                if(filter.Operator is not ("eq" or "neq" or "contains")||(filter.Operator=="contains"&&filter.Value.Length==0))return "invalid_bi_query";
                if(dimension.Type=="date"&&(filter.Operator=="contains"||!DateOnly.TryParseExact(filter.Value,"yyyy-MM-dd",CultureInfo.InvariantCulture,DateTimeStyles.None,out _)))return "invalid_bi_query";
            }
            else if(!measures.Contains(filter.Field)||filter.Operator is not ("eq" or "gte" or "lte")
                ||!long.TryParse(filter.Value,NumberStyles.None,CultureInfo.InvariantCulture,out var value)||value<0||value>1_000_000_000_000)return "invalid_bi_query";
        }
        return null;
    }
    public static BiQuerySpec Normalize(BiQuerySpec spec)=>spec with {
        Dimensions=(spec.Dimensions??[]).ToArray(),Measures=(spec.Measures??[]).ToArray(),Filters=(spec.Filters??[]).ToArray(),
        SortBy=spec.SortBy??spec.Measures![0]
    };
}

