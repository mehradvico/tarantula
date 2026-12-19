using System.Data.Common;
using System.Globalization;
using System.Text.RegularExpressions;
using ClickHouse.Client.ADO;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Tarantula.Application.Diagnostics;
namespace Tarantula.Infrastructure.ClickHouse;
internal sealed partial class ClickHouseDiagnosticsReader(IHttpClientFactory http,IOptions<ClickHouseOptions> options,ILogger<ClickHouseDiagnosticsReader> logger):IDiagnosticsReader
{
    [GeneratedRegex(@"\A[A-Za-z_][A-Za-z0-9_]*\.[A-Za-z_][A-Za-z0-9_]*\z",RegexOptions.CultureInvariant)]
    private static partial Regex TablePattern();
    internal static string Query(DiagnosticSpec spec,string table)
    {
        if(!DiagnosticRules.Valid(spec)||!TablePattern().IsMatch(table))throw new ArgumentException("Invalid diagnostics query.");
        var error=spec.Kind=="errors";
        var common="if(isValidJSON(properties),properties,'{}') AS p, JSONExtractString(p,'app_version') AS raw_version, if(length(raw_version) BETWEEN 1 AND 64 AND match(raw_version,'^[A-Za-z0-9]') AND NOT match(raw_version,'[^A-Za-z0-9._+-]'),raw_version,'unknown') AS app_version";
        var where="project_id={project:String} AND received_at>=toDateTime64({start:String},3,'UTC') AND received_at<=toDateTime64({end:String},3,'UTC') AND consent IN (2,3)"+(spec.Version is null?"":" AND app_version={version:String}");
        string fields,dimensions,filter,sort;
        if(error)
        {
            common+=", JSONExtractString(p,'error_type') AS error_type, JSONExtractString(p,'script_path') AS raw_script, if(length(raw_script)<=200 AND match(raw_script,'^/[A-Za-z0-9_./-]{1,180}[.](js|mjs|wasm)$') AND NOT startsWith(raw_script,'//') AND NOT match(raw_script,'[^A-Za-z0-9_./-]') AND position(raw_script,'..')=0,raw_script,'unknown') AS script_path, toInt64OrNull(JSONExtractRaw(p,'line')) AS line_number, toInt64OrNull(JSONExtractRaw(p,'column')) AS column_number";
            dimensions="error_type,script_path,line_number,column_number,app_version";
            fields="error_type,script_path,line_number,column_number,app_version,count() AS events,uniqExactIf(anonymous_id,anonymous_id!='') AS users,min(received_at),max(received_at)";
            filter="name='$error' AND error_type IN ('Error','TypeError','ReferenceError','SyntaxError','RangeError','URIError','EvalError','AggregateError','UnhandledRejection') AND line_number BETWEEN 0 AND 10000000 AND column_number BETWEEN 0 AND 10000000";
            sort="events DESC,error_type,script_path,line_number,column_number,app_version";
        }
        else
        {
            common+=", JSONExtractString(p,'metric') AS metric, toFloat64OrNull(JSONExtractRaw(p,'value')) AS metric_value, if(metric='cls','score','ms') AS unit, quantilesExact(0.5,0.95)(assumeNotNull(metric_value)) AS q";
            dimensions="metric,unit,app_version";
            fields="metric,unit,app_version,count() AS samples,uniqExactIf(anonymous_id,anonymous_id!='') AS users,q[1],q[2],min(assumeNotNull(metric_value)),max(assumeNotNull(metric_value))";
            filter="name='$performance' AND metric IN ('navigation_duration','ttfb','dom_content_loaded','load','fcp','lcp','network_duration','cls') AND isNotNull(metric_value) AND isFinite(assumeNotNull(metric_value)) AND metric_value>=0 AND metric_value<=if(metric='cls',100,3600000)";
            sort="samples DESC,metric,unit,app_version";
        }
        // Both exact impact totals and groups share one storage snapshot. Grand quantiles are never exposed.
        return $"WITH {common} SELECT GROUPING({dimensions})>0 AS total,{fields} FROM {table} WHERE ({where}) AND ({filter}) GROUP BY GROUPING SETS ((),({dimensions})) ORDER BY total DESC,{sort} LIMIT {(error?102:1002)} SETTINGS max_execution_time=20,max_memory_usage=134217728,max_threads=1,cancel_http_readonly_queries_on_client_close=1";
    }
    public async Task<DiagnosticsData> ReadAsync(string project,DiagnosticSpec spec,DateTimeOffset at,CancellationToken ct)
    {
        if(!DiagnosticRules.Valid(spec)||!TablePattern().IsMatch(ClickHouseSchema.EventsTable(options.Value)))return new(false,0,0,[],[],false);
        try
        {
            using var connection=new ClickHouseConnection(options.Value.ConnectionString,http.CreateClient(ClickHouseEventStore.HttpClientName));await connection.OpenAsync(ct);
            using var command=connection.CreateCommand();command.CommandTimeout=20;command.CommandText=Query(spec,ClickHouseSchema.EventsTable(options.Value));
            void Param(string key,object value){var parameter=command.CreateParameter();parameter.ParameterName=key;parameter.Value=value;command.Parameters.Add(parameter);}
            Param("project",project);Param("start",at.AddDays(-spec.Days).UtcDateTime.ToString("yyyy-MM-dd HH:mm:ss.fff",CultureInfo.InvariantCulture));Param("end",at.UtcDateTime.ToString("yyyy-MM-dd HH:mm:ss.fff",CultureInfo.InvariantCulture));if(spec.Version is not null)Param("version",spec.Version);
            var errors=new List<DiagnosticErrorGroup>();var metrics=new List<DiagnosticMetricGroup>();long events=0,users=0;var totalSeen=false;var truncated=false;
            using var rows=await command.ExecuteReaderAsync(ct);
            while(await rows.ReadAsync(ct))
            {
                var isTotal=Convert.ToBoolean(rows.GetValue(0),CultureInfo.InvariantCulture);var countIndex=spec.Kind=="errors"?6:4;
                if(isTotal){events=Convert.ToInt64(rows.GetValue(countIndex),CultureInfo.InvariantCulture);users=Convert.ToInt64(rows.GetValue(countIndex+1),CultureInfo.InvariantCulture);totalSeen=true;continue;}
                if(spec.Kind=="errors")
                {
                    if(errors.Count>=100){truncated=true;continue;}
                    DateTimeOffset Time(int index)=>new(DateTime.SpecifyKind(rows.GetDateTime(index),DateTimeKind.Utc));
                    errors.Add(new(rows.GetString(1),rows.GetString(2),Convert.ToInt32(rows.GetValue(3),CultureInfo.InvariantCulture),Convert.ToInt32(rows.GetValue(4),CultureInfo.InvariantCulture),rows.GetString(5),Convert.ToInt64(rows.GetValue(6),CultureInfo.InvariantCulture),Convert.ToInt64(rows.GetValue(7),CultureInfo.InvariantCulture),Time(8),Time(9)));
                }
                else
                {
                    if(metrics.Count>=1000){truncated=true;continue;}
                    double Number(int index){var value=Convert.ToDouble(rows.GetValue(index),CultureInfo.InvariantCulture);if(!double.IsFinite(value)||value<0)throw new InvalidDataException("Invalid diagnostic value.");return value;}
                    metrics.Add(new(rows.GetString(1),rows.GetString(2),rows.GetString(3),Convert.ToInt64(rows.GetValue(4),CultureInfo.InvariantCulture),Convert.ToInt64(rows.GetValue(5),CultureInfo.InvariantCulture),Number(6),Number(7),Number(8),Number(9)));
                }
            }
            if(!totalSeen&&(errors.Count>0||metrics.Count>0))throw new InvalidDataException("Missing diagnostic total.");
            return new(true,events,users,errors,metrics,truncated);
        }
        catch(Exception error) when(!ct.IsCancellationRequested&&(error is DbException or HttpRequestException or OperationCanceledException or IOException or OverflowException||error.GetType().Namespace?.StartsWith("ClickHouse.Client",StringComparison.Ordinal)==true))
        {logger.LogWarning("Diagnostic source unavailable ({ErrorType}).",error.GetType().Name);return new(false,0,0,[],[],false);}
    }
}
