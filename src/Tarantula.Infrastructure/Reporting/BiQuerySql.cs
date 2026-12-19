using System.Globalization;
using System.Text.RegularExpressions;
using Tarantula.Application.Reporting;

namespace Tarantula.Infrastructure.Reporting;

internal sealed record BiSqlPlan(string Text,IReadOnlyDictionary<string,object> Parameters);
internal static partial class BiQuerySql
{
    [GeneratedRegex(@"^[A-Za-z_][A-Za-z0-9_]*\.[A-Za-z_][A-Za-z0-9_]*$",RegexOptions.CultureInvariant)]
    private static partial Regex TableName();
    public static BiSqlPlan Build(BiQuerySpec query,string project,DateTimeOffset at,string eventsTable)
    {
        if(BiQueryRules.Validate(query) is not null||!TableName().IsMatch(eventsTable))throw new ArgumentException("Invalid BI query.",nameof(query));
        var spec=BiQueryRules.Normalize(query);var click=spec.Dataset=="events";
        var dimensions=DimensionExpressions(spec.Dataset,spec.GroupBy??"day");var filterDimensions=DimensionExpressions(spec.Dataset,"day");var measures=MeasureExpressions(spec.Dataset);
        var args=new Dictionary<string,object>(StringComparer.Ordinal);
        string Param(string key,string type)=>click?"{"+key+":"+type+"}":"@"+key;
        var custom=spec.From is not null;
        var start=at.AddDays(-spec.Days).UtcDateTime;var end=at.UtcDateTime;
        if(custom)
        {
            var zone=TimeZoneInfo.FindSystemTimeZoneById("Asia/Tehran");
            start=TimeZoneInfo.ConvertTimeToUtc(DateOnly.ParseExact(spec.From!,"yyyy-MM-dd",CultureInfo.InvariantCulture).ToDateTime(TimeOnly.MinValue),zone);
            end=TimeZoneInfo.ConvertTimeToUtc(DateOnly.ParseExact(spec.To!,"yyyy-MM-dd",CultureInfo.InvariantCulture).AddDays(1).ToDateTime(TimeOnly.MinValue),zone);
        }
        var endOperator=custom?" < ":" <= ";
        string table,time,baseWhere;
        if(click)
        {
            table=eventsTable;time="received_at";args["project"]=project;
            args["start"]=start.ToString("yyyy-MM-dd HH:mm:ss.fff",CultureInfo.InvariantCulture);
            args["end"]=end.ToString("yyyy-MM-dd HH:mm:ss.fff",CultureInfo.InvariantCulture);
            baseWhere=$"project_id = {Param("project","String")} AND name NOT IN ('$heartbeat','$page_engagement') AND {time} >= toDateTime64({Param("start","String")},3,'UTC') AND {time}{endOperator}toDateTime64({Param("end","String")},3,'UTC')";
        }
        else
        {
            table=spec.Dataset=="product_sales"?"tarantula.AnalyticsProductPurchases":"tarantula.AnalyticsServiceBookings";
            time=spec.Dataset=="product_sales"?"PaidAt":"CreatedAt";
            args["start"]=start;args["end"]=end;
            baseWhere=$"{time} >= @start AND {time}{endOperator}@end"+(spec.Dataset=="service_bookings"?" AND IsPaid = 1 AND IsCancelled = 0":"");
        }
        var where=new List<string>{baseWhere};var having=new List<string>();
        for(var i=0;i<spec.Filters!.Count;i++)
        {
            var filter=spec.Filters[i];var name="f"+i.ToString(CultureInfo.InvariantCulture);
            if(filterDimensions.TryGetValue(filter.Field,out var expression))
            {
                args[name]=filter.Value.Replace('ي','ی').Replace('ك','ک').ToLowerInvariant();
                var value=Param(name,"String");
                var field=click?$"lowerUTF8(replaceAll(replaceAll({expression},'ي','ی'),'ك','ک'))":$"LOWER(REPLACE(REPLACE({expression},N'ي',N'ی'),N'ك',N'ک'))";
                where.Add(filter.Operator switch{
                    "eq"=>$"{field} = {value}","neq"=>$"{field} != {value}",
                    _=>click?$"positionUTF8({field},{value}) > 0":$"CHARINDEX({value},{field}) > 0"
                });
            }
            else
            {
                args[name]=long.Parse(filter.Value,CultureInfo.InvariantCulture);
                having.Add(measures[filter.Field]+(filter.Operator switch{"gte"=>" >= ","lte"=>" <= ",_=>" = "})+Param(name,"Int64"));
            }
        }
        var dims=spec.Dimensions!;var metrics=spec.Measures!;
        var selections=dims.Select((id,i)=>$"{dimensions[id]} AS d{i}").Concat(metrics.Select((id,i)=>$"{measures[id]} AS m{i}"));
        var ids=dims.Concat(metrics).ToArray();var sort=Array.IndexOf(ids,spec.SortBy!);
        var sortAlias=sort<dims.Count?$"d{sort}":$"m{sort-dims.Count}";
        var ordering=new[]{sortAlias+(spec.Descending?" DESC":" ASC")}.Concat(Enumerable.Range(0,dims.Count).Select(i=>$"d{i}").Where(alias=>alias!=sortAlias).Select(alias=>alias+" ASC"));
        args["take"]=click?(object)(uint)(spec.Limit+1):spec.Limit+1;
        var sql=(click?"":"SET LOCK_TIMEOUT 5000; ")+"SELECT "+(click?"":"TOP (@take) ")+string.Join(", ",selections)+" FROM "+table+" WHERE "+string.Join(" AND ",where.Select(value=>"("+value+")"));
        if(dims.Count>0)sql+=" GROUP BY "+string.Join(", ",dims.Select(id=>dimensions[id]));
        if(having.Count>0)sql+=" HAVING "+string.Join(" AND ",having);
        sql+=" ORDER BY "+string.Join(", ",ordering);
        sql+=click?$" LIMIT {Param("take","UInt32")} SETTINGS max_execution_time=20, max_memory_usage=134217728, max_threads=1, cancel_http_readonly_queries_on_client_close=1":" OPTION (MAXDOP 1)";
        return new(sql,args);
    }
    private static Dictionary<string,string> DimensionExpressions(string dataset,string groupBy)
    {
        var expressions=DailyDimensionExpressions(dataset);
        if(groupBy=="day")return expressions;
        var day=dataset=="events"?"toDate(received_at,'Asia/Tehran')":dataset=="product_sales"?"CAST(PaidAt AT TIME ZONE 'UTC' AT TIME ZONE 'Iran Standard Time' AS date)":"CAST(CreatedAt AT TIME ZONE 'UTC' AT TIME ZONE 'Iran Standard Time' AS date)";
        expressions["day"]=dataset=="events"
            ?groupBy=="month"?$"toString(toStartOfMonth({day}))":$"toString(subtractDays({day},modulo(toDayOfWeek({day})+1,7)))"
            :groupBy=="month"?$"CONVERT(char(10),DATEFROMPARTS(YEAR({day}),MONTH({day}),1),23)":$"CONVERT(char(10),DATEADD(day,-((DATEDIFF(day,CONVERT(date,'19000106',112),{day})%7+7)%7),{day}),23)";
        return expressions;
    }
    private static Dictionary<string,string> DailyDimensionExpressions(string dataset)=>dataset switch
    {
        "events"=>new(){["day"]="toString(toDate(received_at,'Asia/Tehran'))",["event"]="name",["page"]="path(ifNull(url,''))",["referrer"]="domain(ifNull(referrer,''))",["country"]="ifNull(country_code,'')"},
        "product_sales"=>new(){["day"]="CONVERT(char(10),CAST(PaidAt AT TIME ZONE 'UTC' AT TIME ZONE 'Iran Standard Time' AS date),23)",["product"]="CONCAT(ProductId,N' · ',ProductName)"},
        _=>new(){["day"]="CONVERT(char(10),CAST(CreatedAt AT TIME ZONE 'UTC' AT TIME ZONE 'Iran Standard Time' AS date),23)",
            ["kind"]="CASE VendorKind WHEN 2 THEN 'clinic' WHEN 3 THEN 'groomer' WHEN 4 THEN 'coach' WHEN 5 THEN 'pansion' WHEN 6 THEN 'school' ELSE '' END",
            ["vendor"]="CONCAT(VendorKind,':',VendorId,N' · ',VendorName)",
            ["service"]="CONCAT(VendorKind,':',VendorId,':',ServiceId,N' · ',ServiceName)",
            ["package"]="CONCAT(VendorKind,':',VendorId,':',ServiceId,':',PackageId,N' · ',PackageName)"}
    };
    private static Dictionary<string,string> MeasureExpressions(string dataset)=>dataset switch
    {
        "events"=>new(){["events"]="count()",["users"]="uniqExactIf(anonymous_id,anonymous_id != '')",["sessions"]="uniqExactIf(tuple(anonymous_id,session_id),anonymous_id != '' AND session_id != '')",["page_views"]="countIf(name = '$pageview')"},
        "product_sales"=>new(){["orders"]="COUNT_BIG(DISTINCT OrderId)",["units"]="COALESCE(SUM(CONVERT(bigint,Quantity)),0)"},
        _=>new(){["bookings"]="COUNT_BIG(DISTINCT CONCAT(VendorKind,':',ReserveId))"}
    };
}

