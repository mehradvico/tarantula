using System.Globalization;
using System.Text.RegularExpressions;
using Tarantula.Application.Abstractions;
using Tarantula.Application.Common;
namespace Tarantula.Application.Reporting;

public sealed record SqlSourceSpec(string ConnectionString,IReadOnlyList<string>? Schemas);
public sealed record SqlValue(string Name,string Type,string? Value);
public sealed record SqlQuerySpec(SqlSourceSpec? Source,string? Sql,IReadOnlyList<SqlValue>? Parameters,int Limit=100);
public sealed record SqlSourceColumn(string Name,string Type,bool Nullable);
public sealed record SqlSourceTable(string Schema,string Name,IReadOnlyList<SqlSourceColumn> Columns);
public sealed record SqlSourceSchema(IReadOnlyList<SqlSourceTable> Tables,bool Truncated);
public sealed record SqlGridColumn(string Name,string Type);
/// <summary>Cells are strings/null, including exact decimal and bigint values. JSON numbers must not round them.</summary>
public sealed record SqlGrid(IReadOnlyList<SqlGridColumn> Columns,IReadOnlyList<IReadOnlyList<string?>> Rows,bool Truncated,bool TruncatedCells);
public sealed record SqlQueryReport(SqlGrid Data,DateTimeOffset GeneratedAt);
public interface IReadOnlySqlReader
{
    Task<Result<SqlSourceSchema>> ProbeAsync(string project,SqlSourceSpec? source,CancellationToken ct);
    Task<Result<SqlGrid>> QueryAsync(string project,SqlQuerySpec spec,CancellationToken ct);
}
public static partial class SqlQueryRules
{
    [GeneratedRegex(@"\A[A-Za-z_][A-Za-z0-9_]{0,63}\z",RegexOptions.CultureInvariant)]
    private static partial Regex Name();
    [GeneratedRegex(@"\A\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:[.]\d{1,7})?(?:Z|[+-]\d{2}:\d{2})\z",RegexOptions.CultureInvariant)]
    private static partial Regex Date();
    [GeneratedRegex(@"\A[+-]?(?<whole>[0-9]+)(?:[.](?<fraction>[0-9]+))?(?:[eE](?<exponent>[+-]?[0-9]{1,2}))?\z",RegexOptions.CultureInvariant)]
    private static partial Regex Number();
    private static bool ExactNumber(string text,out decimal number)
    {
        number=0;var match=Number().Match(text);if(!match.Success)return false;
        var fraction=match.Groups["fraction"].Value;var exponent=match.Groups["exponent"].Success?int.Parse(match.Groups["exponent"].Value,CultureInfo.InvariantCulture):0;
        if((match.Groups["whole"].Value+fraction).TrimStart('0').TrimEnd('0').Length>28||fraction.TrimEnd('0').Length-exponent>28)return false;
        return decimal.TryParse(text,NumberStyles.Float,CultureInfo.InvariantCulture,out number)&&number is >=-1000000000000m and <=1000000000000m;
    }
    public static bool ValidSource(SqlSourceSpec? source)=>source is null||(!string.IsNullOrWhiteSpace(source.ConnectionString)&&source.ConnectionString.Length<=4096&&!source.ConnectionString.Any(character=>character<' ')&&source.Schemas is {Count:>0 and <=10}&&source.Schemas.All(schema=>schema is not null&&Name().IsMatch(schema))&&source.Schemas.Distinct(StringComparer.OrdinalIgnoreCase).Count()==source.Schemas.Count);
    public static bool Valid(SqlQuerySpec? spec)=>spec is not null&&ValidSource(spec.Source)&&!string.IsNullOrWhiteSpace(spec.Sql)&&spec.Sql.Length<=12000&&spec.Limit is >=1 and <=1000&&(spec.Parameters??[]).Count<=20&&(spec.Parameters??[]).All(parameter=>TryValue(parameter,out _))&&(spec.Parameters??[]).Select(parameter=>parameter.Name).Distinct(StringComparer.OrdinalIgnoreCase).Count()==(spec.Parameters??[]).Count;
    public static bool TryValue(SqlValue? parameter,out object? value)
    {
        value=null;
        if(parameter is null||parameter.Name is null||!Name().IsMatch(parameter.Name)||parameter.Name.StartsWith("__tk_",StringComparison.OrdinalIgnoreCase)||parameter.Type is not("text" or "number" or "date" or "boolean"))return false;
        if(parameter.Value is null)return true;
        if(parameter.Value.Length>2000)return false;
        switch(parameter.Type)
        {
            case "text":value=parameter.Value;return true;
            case "number":if(ExactNumber(parameter.Value,out var number)){value=number;return true;}return false;
            case "date":if(Date().IsMatch(parameter.Value)&&DateTimeOffset.TryParse(parameter.Value,CultureInfo.InvariantCulture,DateTimeStyles.None,out var date)){value=date;return true;}return false;
            case "boolean":if(parameter.Value is "true" or "false"){value=parameter.Value=="true";return true;}return false;
            default:return false;
        }
    }
}
public sealed class SqlExplorerHandler(IProjectRegistry projects,IReadOnlySqlReader reader,TimeProvider clock)
{
    public async Task<Result<SqlSourceSchema>> ProbeAsync(string key,SqlSourceSpec? source,CancellationToken ct)
    {
        var project=await projects.FindByReadKeyAsync(key,ct);
        if(project is null)return Result<SqlSourceSchema>.Failure(ErrorKind.Unauthorized,"unknown_read_key","Unknown read key.");
        if(!SqlQueryRules.ValidSource(source))return Result<SqlSourceSchema>.Failure(ErrorKind.Validation,"invalid_sql_source","Invalid source.");
        return await reader.ProbeAsync(project.Id,source,ct);
    }
    public async Task<Result<SqlQueryReport>> QueryAsync(string key,SqlQuerySpec? spec,CancellationToken ct)
    {
        var project=await projects.FindByReadKeyAsync(key,ct);
        if(project is null)return Result<SqlQueryReport>.Failure(ErrorKind.Unauthorized,"unknown_read_key","Unknown read key.");
        if(!SqlQueryRules.Valid(spec))return Result<SqlQueryReport>.Failure(ErrorKind.Validation,"invalid_sql_query","Invalid query or parameter values.");
        var result=await reader.QueryAsync(project.Id,spec!,ct);
        return result.Error is {} error?Result<SqlQueryReport>.Failure(error):Result<SqlQueryReport>.Success(new(result.Value!,clock.GetUtcNow()));
    }
}
