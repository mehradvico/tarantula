using System.Data.Common;
using System.Globalization;
using System.Text.RegularExpressions;
using ClickHouse.Client.ADO;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Tarantula.Application.Growth;
namespace Tarantula.Infrastructure.ClickHouse;
internal sealed partial class ClickHouseGrowthReader(IHttpClientFactory http,IOptions<ClickHouseOptions> options,ILogger<ClickHouseGrowthReader> logger):IGrowthMeasureReader
{
    [GeneratedRegex(@"\A[A-Za-z_][A-Za-z0-9_]*\.[A-Za-z_][A-Za-z0-9_]*\z",RegexOptions.CultureInvariant)]private static partial Regex TablePattern();
    internal static string Query(string table,GrowthMeasureSpec spec)
    {
        if(!TablePattern().IsMatch(table))throw new ArgumentException("Invalid configured table.");
        // Names of columns/functions are fixed. All request values are ClickHouse typed parameters.
        var property=spec.Kind=="experiment"?"experiment":"message";
        var variant=spec.Kind=="experiment"?"JSONExtractString(p,'variant')":"'message'";
        var allowed=string.Join(",",spec.Variants.Select((_,index)=>"{v"+index+":String}"));
        return $$"""
            WITH raw AS (
                SELECT anonymous_id,name,occurred_at,{{variant}} AS variant,JSONExtractUInt(p,'revision') AS revision,JSONExtractString(p,'{{property}}') AS content_key
                FROM (SELECT *,if(isValidJSON(properties),properties,'{}') AS p FROM {{table}}
                    WHERE project_id={project:String} AND received_at>=toDateTime64({start:String},3,'UTC') AND received_at<=toDateTime64({at:String},3,'UTC')
                      AND occurred_at>=toDateTime64({start:String},3,'UTC') AND occurred_at<=toDateTime64({at:String},3,'UTC') AND consent IN (2,3) AND anonymous_id!=''
                      AND name IN ({exposure:String},{goal:String}))
            ), exposed AS (
                SELECT anonymous_id,argMin(variant,occurred_at) AS variant,min(occurred_at) AS first_at,uniqExact(variant) AS assignments
                FROM raw WHERE name={exposure:String} AND content_key={key:String} AND revision={revision:UInt64} AND occurred_at<toDateTime64({end:String},3,'UTC')
                GROUP BY anonymous_id
            ), subjects AS (
                SELECT e.anonymous_id,e.variant,e.first_at,e.assignments,
                    max(toUInt8(g.name={goal:String} AND g.occurred_at>e.first_at AND g.occurred_at<=e.first_at+toIntervalHour({window:UInt16}))) AS converted
                FROM exposed e LEFT JOIN (SELECT anonymous_id,name,occurred_at FROM raw WHERE name={goal:String}) g ON e.anonymous_id=g.anonymous_id
                GROUP BY e.anonymous_id,e.variant,e.first_at,e.assignments
            )
            SELECT if(variant IN ({{allowed}}),variant,'__invalid') AS bucket,
                countIf(assignments=1 AND variant IN ({{allowed}}) AND first_at<=toDateTime64({mature:String},3,'UTC')) AS subjects,
                countIf(assignments=1 AND variant IN ({{allowed}}) AND first_at<=toDateTime64({mature:String},3,'UTC') AND converted=1) AS conversions,
                countIf(assignments=1 AND variant IN ({{allowed}}) AND first_at>toDateTime64({mature:String},3,'UTC')) AS immature,
                countIf(assignments!=1 OR variant NOT IN ({{allowed}})) AS contaminated
            FROM subjects GROUP BY bucket ORDER BY bucket LIMIT 5
            SETTINGS max_execution_time=20,max_memory_usage=134217728,max_threads=1,cancel_http_readonly_queries_on_client_close=1
            """;
    }
    public async Task<GrowthMeasureData> ReadAsync(string project,GrowthMeasureSpec spec,DateTimeOffset at,CancellationToken ct)
    {
        if(!GrowthMeasureRules.Valid(spec,at))return new(false,[]);
        try
        {
            using var connection=new ClickHouseConnection(options.Value.ConnectionString,http.CreateClient(ClickHouseEventStore.HttpClientName));await connection.OpenAsync(ct);
            using var command=connection.CreateCommand();command.CommandTimeout=20;command.CommandText=Query(ClickHouseSchema.EventsTable(options.Value),spec);
            void Param(string name,object value){var p=command.CreateParameter();p.ParameterName=name;p.Value=value;command.Parameters.Add(p);}
            static string Stamp(DateTimeOffset value)=>value.UtcDateTime.ToString("yyyy-MM-dd HH:mm:ss.fff",CultureInfo.InvariantCulture);
            var start=spec.Since>at.AddDays(-spec.Days)?spec.Since:at.AddDays(-spec.Days);
            Param("project",project);Param("key",spec.Key);Param("revision",(ulong)spec.Revision);Param("exposure",spec.Kind=="experiment"?"experiment_exposure":"in_app_impression");Param("goal",spec.Goal);
            Param("start",Stamp(start));Param("at",Stamp(at));Param("end",Stamp(spec.EndsAt is {} end&&end<at?end:at));Param("mature",Stamp(at.AddHours(-spec.WindowHours)));Param("window",(ushort)spec.WindowHours);
            for(var i=0;i<spec.Variants.Count;i++)Param("v"+i,spec.Variants[i]);
            var result=new List<GrowthMeasureRow>();using var rows=await command.ExecuteReaderAsync(ct);
            while(await rows.ReadAsync(ct)){long Count(int index){var count=Convert.ToInt64(rows.GetValue(index),CultureInfo.InvariantCulture);if(count is <0 or >1000000000000)throw new InvalidDataException("Invalid measurement count.");return count;}var value=new GrowthMeasureRow(rows.GetString(0),Count(1),Count(2),Count(3),Count(4));if(value.Conversions>value.Subjects)throw new InvalidDataException("Invalid conversion count.");result.Add(value);}
            return new(true,result);
        }
        catch(Exception error) when(!ct.IsCancellationRequested&&(error is DbException or HttpRequestException or OperationCanceledException or IOException or OverflowException||error.GetType().Namespace?.StartsWith("ClickHouse.Client",StringComparison.Ordinal)==true))
        {logger.LogWarning("Growth measurements unavailable ({ErrorType}).",error.GetType().Name);return new(false,[]);}
    }
}
