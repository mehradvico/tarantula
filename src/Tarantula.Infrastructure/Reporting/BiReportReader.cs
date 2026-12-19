using System.Data;
using System.Data.Common;
using ClickHouse.Client.ADO;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Tarantula.Application.Reporting;
using Tarantula.Infrastructure.ClickHouse;
using Tarantula.Infrastructure.Pastil;

namespace Tarantula.Infrastructure.Reporting;

internal sealed class BiReportReader(IHttpClientFactory http,IOptions<ClickHouseOptions> clickOptions,IOptions<PastilOptions> pastilOptions,ILogger<BiReportReader> logger):IBiReportReader
{
    public async Task<BiReportData> ReadAsync(string project,BiQuerySpec query,DateTimeOffset at,CancellationToken ct)
    {
        var spec=BiQueryRules.Normalize(query);var click=spec.Dataset=="events";
        if(!click&&(project!="pastil"||string.IsNullOrWhiteSpace(pastilOptions.Value.ConnectionString)))return new(false,[],false);
        var plan=BiQuerySql.Build(spec,project,at,ClickHouseSchema.EventsTable(clickOptions.Value));
        try
        {
            using DbConnection connection=click
                ?new ClickHouseConnection(clickOptions.Value.ConnectionString,http.CreateClient(ClickHouseEventStore.HttpClientName))
                :new SqlConnection(new SqlConnectionStringBuilder(pastilOptions.Value.ConnectionString){ApplicationIntent=ApplicationIntent.ReadOnly}.ConnectionString);
            await connection.OpenAsync(ct);
            using var command=connection.CreateCommand();command.CommandText=plan.Text;
            command.CommandTimeout=Math.Clamp(pastilOptions.Value.CommandTimeoutSeconds,1,20);
            foreach(var(key,value) in plan.Parameters)
            {
                var parameter=command.CreateParameter();parameter.ParameterName=click?key:"@"+key;parameter.Value=value;
                if(parameter is SqlParameter sql)
                {
                    sql.SqlDbType=value switch{DateTime=>SqlDbType.DateTime2,long=>SqlDbType.BigInt,int=>SqlDbType.Int,_=>SqlDbType.NVarChar};
                    if(value is string)sql.Size=200;
                }
                command.Parameters.Add(parameter);
            }
            var result=new List<BiRow>();var truncated=false;
            using var rows=await command.ExecuteReaderAsync(ct);
            while(await rows.ReadAsync(ct))
            {
                if(result.Count>=spec.Limit){truncated=true;break;}
                var dimensions=new Dictionary<string,string>(StringComparer.Ordinal);var measures=new Dictionary<string,long>(StringComparer.Ordinal);
                for(var i=0;i<spec.Dimensions!.Count;i++)dimensions[spec.Dimensions[i]]=rows.GetString(i);
                for(var i=0;i<spec.Measures!.Count;i++)measures[spec.Measures[i]]=Convert.ToInt64(rows.GetValue(spec.Dimensions.Count+i),System.Globalization.CultureInfo.InvariantCulture);
                result.Add(new(dimensions,measures));
            }
            return new(true,result,truncated);
        }
        catch(Exception error) when(!ct.IsCancellationRequested&&(error is DbException or HttpRequestException or OperationCanceledException or OverflowException))
        {
            logger.LogWarning("BI source {Source} unavailable ({ErrorType}).",spec.Dataset,error.GetType().Name);
            return new(false,[],false);
        }
    }
}
