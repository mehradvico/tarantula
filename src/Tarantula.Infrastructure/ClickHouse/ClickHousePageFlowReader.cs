using System.Data.Common;
using System.Globalization;
using ClickHouse.Client.ADO;
using Microsoft.Extensions.Options;
using Tarantula.Application.Abstractions;
namespace Tarantula.Infrastructure.ClickHouse;

internal sealed class ClickHousePageFlowReader(IHttpClientFactory http,IOptions<ClickHouseOptions> options):IPageFlowReader
{
    private const string Limits=" SETTINGS max_execution_time=10,max_memory_usage=67108864,max_threads=1";
    private string Table=>ClickHouseSchema.EventsTable(options.Value);
    private static string ValidPage(string value)=>$"startsWith({value},'/') AND NOT startsWith({value},'//') AND lengthUTF8({value})<=500 AND position({value},'?')=0 AND position({value},'#')=0 AND position({value},char(92))=0 AND NOT match({value},'[[:cntrl:]]')";
    private const string Window="project_id={pid:String} AND received_at>=toDateTime64({start:String},3,'UTC')-INTERVAL 30 MINUTE AND received_at<=toDateTime64({snapshot:String},3,'UTC') AND occurred_at>=toDateTime64({start:String},3,'UTC')-INTERVAL 30 MINUTE AND occurred_at<=toDateTime64({snapshot:String},3,'UTC') AND consent IN (2,3) AND anonymous_id!='' AND session_id!=''";
    public async Task<PageFlowReport> GetAsync(string project,int days,IReadOnlyList<string> requested,DateTimeOffset snapshot,CancellationToken ct)
    {
        using var deadline=CancellationTokenSource.CreateLinkedTokenSource(ct);deadline.CancelAfter(TimeSpan.FromSeconds(30));ct=deadline.Token;
        using var connection=new ClickHouseConnection(options.Value.ConnectionString,http.CreateClient(ClickHouseEventStore.HttpClientName));await connection.OpenAsync(ct);
        var pages=new List<FlowStartPage>();
        using(var command=Command(connection,$$"""
            SELECT path(ifNull(url,'')) AS page,count(),uniqExact(anonymous_id) FROM {{Table}}
            WHERE {{Window}} AND name='$pageview' AND occurred_at>=toDateTime64({start:String},3,'UTC')
             AND {{ValidPage("page")}}
            GROUP BY page ORDER BY count() DESC,page LIMIT 50
            """,project,days,snapshot,requested))
        using(var rows=await command.ExecuteReaderAsync(ct))
            while(await rows.ReadAsync(ct))pages.Add(new(rows.GetString(0),Number(rows,1),Number(rows,2)));
        var trail=requested.Count>0?requested.ToArray():pages.Count>0?[pages[0].Page]:Array.Empty<string>();
        var empty=new PageFlowStats(0,0,0,0,null,null);
        if(trail.Length==0)return new(days,snapshot.ToString("O"),trail,pages,empty,[],[]);
        var source=Source(trail.Length)+"\n";
        PageFlowStats stats;
        using(var command=Command(connection,source+"""
            SELECT count(),uniqExact(anonymous_id),
             countIf(timing_known=1 AND timing_limited=0 AND view_occurrences=1 AND complete=1),
             countIf(timing_known=1 AND (timing_limited=1 OR view_occurrences!=1)),
             if(countIf(timing_known=1 AND timing_limited=0 AND view_occurrences=1 AND complete=1)=0,NULL,avgIf(active_ms/1000.0,timing_known=1 AND timing_limited=0 AND view_occurrences=1 AND complete=1)),
             if(countIf(timing_known=1 AND timing_limited=0 AND view_occurrences=1 AND complete=1)=0,NULL,quantileExactIf(0.5)(active_ms/1000.0,timing_known=1 AND timing_limited=0 AND view_occurrences=1 AND complete=1))
            FROM selected
            """,project,days,snapshot,trail))
        using(var rows=await command.ExecuteReaderAsync(ct))
        {
            await rows.ReadAsync(ct);stats=new(Number(rows,0),Number(rows,1),Number(rows,2),Number(rows,3),NullableNumber(rows,4),NullableNumber(rows,5));
        }
        var incoming=await Branches(connection,source,true,stats.Visits,project,days,snapshot,trail,ct);
        var outgoing=await Branches(connection,source,false,stats.Visits,project,days,snapshot,trail,ct);
        return new(days,snapshot.ToString("O"),trail,pages,stats,incoming,outgoing);
    }
    private string Source(int depth)
    {
        // Only generated integer offsets enter SQL text; route values always use typed parameters.
        var conditions=string.Join(" AND ",Enumerable.Range(0,depth).Select(index=>$"tupleElement(arrayElement(views,toInt64(n)-{depth-index-1}),4)={{p{index}:String}}"));
        var strict=string.Join(" AND ",Enumerable.Range(1,depth-1).Select(index=>$"tupleElement(arrayElement(views,toInt64(n)-{depth-index-1}),1)>tupleElement(arrayElement(views,toInt64(n)-{depth-index}),1)"));
        if(strict.Length>0)
        {
            conditions+=" AND "+strict;
            // No arbitrary member of an equal-time group can define a trail edge.
            // Check neighbors outside the selected prefix as well as within it.
            conditions+=" AND "+string.Join(" AND ",Enumerable.Range(0,depth).Select(index=>{
                var position=$"toInt64(n)-{depth-index-1}";
                var at=$"tupleElement(arrayElement(views,{position}),1)";
                return $"(({position})=1 OR tupleElement(arrayElement(views,{position}-1),1)<{at}) AND (({position})=length(views) OR tupleElement(arrayElement(views,{position}+1),1)>{at})";
            }));
        }
        return $$"""
            WITH raw AS (
             SELECT anonymous_id,session_id,occurred_at AS at,received_at,toString(id) AS eid,name,path(ifNull(url,'')) AS page,
              if(isValidJSON(properties),properties,'{}') AS p,JSONExtractString(p,'viewId') AS view_id
             FROM {{Table}} WHERE {{Window}}
            ), sessions AS (
             SELECT anonymous_id,session_id,max(at) AS last_at,
              arraySort(groupArrayIf((at,received_at,eid,page,view_id),name='$pageview')) AS views
             FROM raw GROUP BY anonymous_id,session_id
            ), expanded AS (
             SELECT anonymous_id,session_id,last_at,views,n,arrayElement(views,n) AS current,
              arrayElement(views,toInt64(n)-1) AS previous,arrayElement(views,n+1) AS following,
              n>1 AS has_previous,n<length(views) AS has_next,
              NOT (has_previous AND previous.1=current.1) AND NOT (has_next AND following.1=current.1) AS current_unique,
              n<=2 OR tupleElement(arrayElement(views,toInt64(n)-2),1)<previous.1 AS previous_unique,
              n+2>length(views) OR tupleElement(arrayElement(views,n+2),1)>following.1 AS following_unique
             FROM sessions ARRAY JOIN arrayEnumerate(views) AS n
            ), visits AS (
             SELECT *,count() OVER(PARTITION BY anonymous_id,session_id,current.5) AS view_occurrences
             FROM expanded
            ), timing AS (
             SELECT anonymous_id,session_id,view_id,max(JSONExtractUInt(p,'activeMs')) AS active_ms,
              max(toUInt8(JSONExtractBool(p,'limited'))) AS timing_limited,toUInt8(1) AS timing_known
             FROM raw WHERE name='$page_engagement' AND match(view_id,'^pv_[a-f0-9]{32}$')
              AND JSONType(p,'activeMs') IN ('Int64','UInt64') AND JSONExtractInt(p,'activeMs')>=0 AND JSONExtractUInt(p,'activeMs')<=86400000
             GROUP BY anonymous_id,session_id,view_id
            ), selected AS (
             SELECT v.*,
              if(current_unique AND has_next AND following_unique AND following.1>current.1,1,if(current_unique AND NOT has_next AND last_at<=toDateTime64({snapshot:String},3,'UTC')-INTERVAL 30 MINUTE,1,0)) AS complete,
              t.active_ms AS active_ms,t.timing_limited AS timing_limited,t.timing_known AS timing_known
             FROM visits v LEFT JOIN timing t ON v.anonymous_id=t.anonymous_id AND v.session_id=t.session_id AND tupleElement(v.current,5)=t.view_id
             WHERE n>={{depth}} AND {{conditions}} AND tupleElement(arrayElement(views,toInt64(n)-{{depth-1}}),1)>=toDateTime64({start:String},3,'UTC')
            )
            """;
    }
    private static async Task<IReadOnlyList<FlowBranch>> Branches(ClickHouseConnection connection,string source,bool incoming,long total,string project,int days,DateTimeOffset snapshot,IReadOnlyList<string> trail,CancellationToken ct)
    {
        var edgeKind=incoming?"if(NOT current_unique,'ambiguous',if(NOT has_previous,'entry',if(previous_unique AND previous.1<current.1,'page','ambiguous')))":"if(NOT current_unique,'ambiguous',if(has_next,if(following_unique AND following.1>current.1,'page','ambiguous'),if(complete=1,'exit','pending')))";
        var target=incoming?"previous.4":"following.4";
        // Invalid/unrepresentable pathnames remain in session order and count as other;
        // dropping them here would invent a direct transition past an unknown page.
        var kind=$"if(({edgeKind})='page' AND NOT ({ValidPage(target)}),'other',({edgeKind}))";
        var branches=new List<FlowBranch>();
        using var command=Command(connection,source+$"SELECT {kind} AS kind,if(kind='page',{target},'') AS target,count() AS visits FROM selected GROUP BY kind,target ORDER BY kind,visits DESC,target LIMIT 12 BY kind",project,days,snapshot,trail);
        using var rows=await command.ExecuteReaderAsync(ct);
        while(await rows.ReadAsync(ct)){var type=rows.GetString(0);branches.Add(new(type,type=="page"?rows.GetString(1):null,Number(rows,2)));}
        var other=total-branches.Sum(row=>row.Visits);if(other<0)throw new InvalidOperationException("Flow branch totals are inconsistent.");
        other+=branches.Where(row=>row.Kind=="other").Sum(row=>row.Visits);branches.RemoveAll(row=>row.Kind=="other");
        if(other>0)branches.Add(new("other",null,other));
        return branches;
    }
    private static DbCommand Command(ClickHouseConnection connection,string sql,string project,int days,DateTimeOffset snapshot,IReadOnlyList<string> trail)
    {
        var command=connection.CreateCommand();command.CommandText=sql+Limits;command.CommandTimeout=12;
        Add(command,"pid",project);Add(command,"start",snapshot.AddDays(-days).UtcDateTime.ToString("yyyy-MM-dd HH:mm:ss.fff",CultureInfo.InvariantCulture));Add(command,"snapshot",snapshot.UtcDateTime.ToString("yyyy-MM-dd HH:mm:ss.fff",CultureInfo.InvariantCulture));
        for(var index=0;index<trail.Count;index++)Add(command,"p"+index,trail[index]);return command;
    }
    private static void Add(DbCommand command,string name,object value){var parameter=command.CreateParameter();parameter.ParameterName=name;parameter.Value=value;command.Parameters.Add(parameter);}
    private static long Number(DbDataReader rows,int index)=>Convert.ToInt64(rows.GetValue(index),CultureInfo.InvariantCulture);
    private static double? NullableNumber(DbDataReader rows,int index)=>rows.IsDBNull(index)?null:Convert.ToDouble(rows.GetValue(index),CultureInfo.InvariantCulture);
}
