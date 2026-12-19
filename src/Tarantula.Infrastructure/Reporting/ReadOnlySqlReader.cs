using System.Data;
using System.Data.SqlTypes;
using System.Globalization;
using System.Text.Json;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Tarantula.Application.Common;
using Tarantula.Application.Reporting;
using Tarantula.Infrastructure.Pastil;
namespace Tarantula.Infrastructure.Reporting;

internal sealed class ReadOnlySqlReader:IReadOnlySqlReader
{
    private readonly SqlBiOptions options;private readonly PastilOptions pastil;private readonly ILogger<ReadOnlySqlReader> logger;
    private readonly Func<string,CancellationToken,Task<SqlConnection>> open;
    private readonly TimeSpan budget;
    public ReadOnlySqlReader(IOptions<SqlBiOptions> options,IOptions<PastilOptions> pastil,ILogger<ReadOnlySqlReader> logger):this(options,pastil,logger,OpenAsync){}
    internal ReadOnlySqlReader(IOptions<SqlBiOptions> options,IOptions<PastilOptions> pastil,ILogger<ReadOnlySqlReader> logger,Func<string,CancellationToken,Task<SqlConnection>> open,TimeSpan? budget=null)
    {this.options=options.Value;this.pastil=pastil.Value;this.logger=logger;this.open=open;this.budget=TimeSpan.FromMilliseconds(Math.Clamp((budget??TimeSpan.FromSeconds(20)).TotalMilliseconds,1,20000));}
    private static async Task<SqlConnection> OpenAsync(string text,CancellationToken ct)
    {var connection=new SqlConnection(text);try{await connection.OpenAsync(ct);return connection;}catch{await connection.DisposeAsync();throw;}}
    public async Task<Result<SqlSourceSchema>> ProbeAsync(string project,SqlSourceSpec? source,CancellationToken ct)
    {
        var resolved=SqlSourcePolicy.Resolve(project,source,options,pastil);if(resolved.Error is {} failure)return Result<SqlSourceSchema>.Failure(failure);
        var requestToken=ct;using var deadline=CancellationTokenSource.CreateLinkedTokenSource(ct);deadline.CancelAfter(budget);ct=deadline.Token;
        try
        {
            await using var connection=await open(resolved.Value!.ConnectionString,ct);
            if(!await ReadOnlySqlIdentity.VerifyAsync(connection,ct))return Result<SqlSourceSchema>.Failure(ErrorKind.Forbidden,"sql_source_not_readonly","The identity has privileges beyond readonly data access.");
            var schema=await SchemaAsync(connection,resolved.Value,ct);ct.ThrowIfCancellationRequested();return Result<SqlSourceSchema>.Success(schema);
        }
        catch(Exception error) when(requestToken.IsCancellationRequested&&error is SqlException or IOException or OperationCanceledException or InvalidOperationException)
        {throw new OperationCanceledException(requestToken);}
        catch(Exception error) when(!requestToken.IsCancellationRequested&&error is SqlException or IOException or OperationCanceledException or InvalidOperationException)
        {logger.LogWarning("SQL schema unavailable ({ErrorType}).",error.GetType().Name);return Result<SqlSourceSchema>.Failure(ErrorKind.Unavailable,"sql_source_unavailable","Source unavailable.");}
    }
    private static async Task<SqlSourceSchema> SchemaAsync(SqlConnection connection,SqlResolvedSource source,CancellationToken ct)
    {
        var schemaNames=source.Schemas.Select((_,index)=>"@schema"+index).ToArray();
        using var command=new SqlCommand("SELECT s.name,o.name,c.name,t.name,c.is_nullable,c.column_id FROM sys.objects o JOIN sys.schemas s ON s.schema_id=o.schema_id JOIN sys.columns c ON c.object_id=o.object_id JOIN sys.types t ON t.user_type_id=c.user_type_id WHERE o.type IN ('U','V') AND o.is_ms_shipped=0 AND s.name IN ("+string.Join(',',schemaNames)+") AND HAS_PERMS_BY_NAME(QUOTENAME(s.name)+'.'+QUOTENAME(o.name),'OBJECT','SELECT')=1 ORDER BY s.name,o.name,c.column_id",connection){CommandTimeout=10};
        using var cancellation=CancelCommand(command,ct);
        for(var i=0;i<schemaNames.Length;i++)command.Parameters.Add(schemaNames[i],SqlDbType.NVarChar,128).Value=source.Schemas[i];
        var tables=new List<SqlSourceTable>();var truncated=false;
        using var rows=await command.ExecuteReaderAsync(CommandBehavior.SequentialAccess,ct);
        while(await rows.ReadAsync(ct))
        {
            var schema=rows.GetString(0);var name=rows.GetString(1);
            if(!source.Schemas.Contains(schema,StringComparer.Ordinal)||!source.Tables.Contains(schema+"."+name,StringComparer.Ordinal))continue;
            var column=new SqlSourceColumn(rows.GetString(2),rows.GetString(3),rows.GetBoolean(4));
            var table=tables.LastOrDefault();
            if(table is null||table.Schema!=schema||table.Name!=name)
            {if(tables.Count>=100){truncated=true;command.Cancel();break;}table=new(schema,name,new List<SqlSourceColumn>());tables.Add(table);}
            if(table.Columns.Count>=64){truncated=true;continue;}((List<SqlSourceColumn>)table.Columns).Add(column);
        }
        return new(tables,truncated);
    }
    public async Task<Result<SqlGrid>> QueryAsync(string project,SqlQuerySpec spec,CancellationToken ct)
    {
        if(!SqlQueryRules.Valid(spec))return Result<SqlGrid>.Failure(ErrorKind.Validation,"invalid_sql_query","Invalid query.");
        var resolved=SqlSourcePolicy.Resolve(project,spec.Source,options,pastil);if(resolved.Error is {} failure)return Result<SqlGrid>.Failure(failure);
        var requestToken=ct;using var deadline=CancellationTokenSource.CreateLinkedTokenSource(ct);deadline.CancelAfter(budget);ct=deadline.Token;
        try
        {
            await using var connection=await open(resolved.Value!.ConnectionString,ct);
            if(!await ReadOnlySqlIdentity.VerifyAsync(connection,ct))return Result<SqlGrid>.Failure(ErrorKind.Forbidden,"sql_source_not_readonly","The identity has privileges beyond readonly data access.");
            var schema=await SchemaAsync(connection,resolved.Value,ct);
            var query=ReadOnlySql.Compile(spec.Sql,resolved.Value.Schemas,schema.Tables.Select(table=>table.Schema+"."+table.Name).ToArray(),(spec.Parameters??[]).Select(parameter=>parameter.Name).ToArray(),spec.Limit);
            if(query is null)return Result<SqlGrid>.Failure(ErrorKind.Validation,"sql_not_allowed","Only the approved SELECT language and discovered sources are allowed.");
            using var command=new SqlCommand(query,connection){CommandTimeout=20};
            using var cancellation=CancelCommand(command,ct);
            ct.ThrowIfCancellationRequested();
            foreach(var item in spec.Parameters??[])
            {
                SqlQueryRules.TryValue(item,out var value);var parameter=command.Parameters.Add("@"+item.Name,item.Type switch{"number"=>SqlDbType.Decimal,"date"=>SqlDbType.DateTimeOffset,"boolean"=>SqlDbType.Bit,_=>SqlDbType.NVarChar});
                if(item.Type=="text")parameter.Size=2000;
                if(value is decimal number){var exact=new SqlDecimal(number);parameter.Precision=exact.Precision;parameter.Scale=exact.Scale;}
                parameter.Value=value??DBNull.Value;
            }
            using var rows=await command.ExecuteReaderAsync(CommandBehavior.SequentialAccess,ct);
            if(rows.FieldCount>64)return Result<SqlGrid>.Failure(ErrorKind.TooLarge,"sql_result_too_wide","Choose at most64result columns.");
            var columns=Enumerable.Range(0,rows.FieldCount).Select(index=>new SqlGridColumn(rows.GetName(index),Type(rows.GetDataTypeName(index)))).ToArray();
            var result=new List<IReadOnlyList<string?>>();var truncated=false;var clipped=false;var size=JsonSerializer.SerializeToUtf8Bytes(columns).Length+512;
            while(await rows.ReadAsync(ct))
            {
                if(result.Count>=spec.Limit){truncated=true;command.Cancel();break;}
                var row=new string?[columns.Length];for(var i=0;i<row.Length;i++){var cell=await CellAsync(rows,i,ct);row[i]=cell.Value;clipped|=cell.Truncated;}
                var bytes=JsonSerializer.SerializeToUtf8Bytes(row).Length+1;if(size+bytes>2*1024*1024){truncated=true;command.Cancel();break;}size+=bytes;result.Add(row);
            }
            ct.ThrowIfCancellationRequested();
            return Result<SqlGrid>.Success(new(columns,result,truncated,clipped));
        }
        catch(Exception error) when(requestToken.IsCancellationRequested&&error is SqlException or IOException or OperationCanceledException or InvalidOperationException)
        {throw new OperationCanceledException(requestToken);}
        catch(Exception error) when(!requestToken.IsCancellationRequested&&error is SqlException or IOException or OperationCanceledException or InvalidOperationException or OverflowException)
        {logger.LogWarning("SQL query unavailable ({ErrorType}).",error.GetType().Name);return Result<SqlGrid>.Failure(ErrorKind.Unavailable,error is SqlException sql&&sql.Number==8649?"sql_query_budget_exceeded":"sql_source_unavailable","Source unavailable or query exceeded its budget.");}
    }
    private static CancellationTokenRegistration CancelCommand(SqlCommand command,CancellationToken ct)=>ct.Register(static state=>
    {try{((SqlCommand)state!).Cancel();}catch(InvalidOperationException){}catch(SqlException){}},command);
    private static string Type(string name)=>name.ToLowerInvariant() switch
    {"bigint" or "int" or "smallint" or "tinyint" or "decimal" or "numeric" or "money" or "smallmoney" or "float" or "real"=>"number","date" or "datetime" or "datetime2" or "smalldatetime" or "datetimeoffset" or "time"=>"date",_=>"text"};
    private static async Task<(string? Value,bool Truncated)> CellAsync(SqlDataReader rows,int index,CancellationToken ct)
    {
        if(await rows.IsDBNullAsync(index,ct))return (null,false);
        var type=rows.GetDataTypeName(index).ToLowerInvariant();
        if(type is "varchar" or "nvarchar" or "char" or "nchar" or "text" or "ntext" or "xml" or "json")
        {using var reader=rows.GetTextReader(index);var buffer=new char[4001];var count=await reader.ReadBlockAsync(buffer.AsMemory(),ct);var length=Math.Min(count,4000);if(length>0&&char.IsHighSurrogate(buffer[length-1]))length--;return(new string(buffer,0,length),count>4000);}
        if(type is "decimal" or "numeric")return(rows.GetSqlDecimal(index).ToString(),false);
        if(type is "date" or "datetime" or "datetime2" or "smalldatetime")return(rows.GetDateTime(index).ToString("O",CultureInfo.InvariantCulture),false);
        if(type=="datetimeoffset")return(rows.GetFieldValue<DateTimeOffset>(index).ToString("O",CultureInfo.InvariantCulture),false);
        if(type=="time")return(rows.GetFieldValue<TimeSpan>(index).ToString("c",CultureInfo.InvariantCulture),false);
        if(type=="uniqueidentifier")return(rows.GetGuid(index).ToString("D"),false);
        if(type=="bit")return(rows.GetBoolean(index)?"true":"false",false);
        if(type is "binary" or "varbinary" or "image" or "timestamp" or "rowversion")return("[binary:"+rows.GetBytes(index,0,null,0,0).ToString(CultureInfo.InvariantCulture)+"]",true);
        if(Type(type)=="number")return(Convert.ToString(rows.GetValue(index),CultureInfo.InvariantCulture),false);
        return("[unsupported]",true);
    }
}
