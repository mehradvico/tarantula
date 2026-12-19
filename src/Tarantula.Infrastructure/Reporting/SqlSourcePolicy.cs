using Microsoft.Data.SqlClient;
using System.Text.Json;
using Tarantula.Application.Common;
using Tarantula.Application.Reporting;
using Tarantula.Infrastructure.Pastil;
namespace Tarantula.Infrastructure.Reporting;

public sealed class SqlApprovedSource
{
    public string Project {get;set;}="";
    public string Server {get;set;}="";
    public string Database {get;set;}="";
    public string[] Schemas {get;set;}=[];
    // An operator-vetted object boundary, including its dependencies/computed columns. Discovery never approves an object.
    public string[] Objects {get;set;}=[];
}
public sealed class SqlBiOptions
{
    public SqlApprovedSource[] AllowedSources {get;set;}=[];
    public string AllowedSourcesJson {get;set;}="";
    internal IReadOnlyList<SqlApprovedSource> ApprovedSources()
    {
        if(AllowedSourcesJson.Length>65536)return [];
        if(AllowedSourcesJson.Length==0)return AllowedSources is {Length:<=32}?AllowedSources:[];
        try
        {
            var sources=JsonSerializer.Deserialize<SqlApprovedSource[]>(AllowedSourcesJson,new JsonSerializerOptions{MaxDepth=8});
            return sources is {Length:<=32}&&sources.All(item=>item is not null&&item.Schemas is {Length:>0 and <=10}&&item.Objects is {Length:>0 and <=100})?sources:[];
        }
        catch(JsonException){return [];}
    }
}
internal sealed record SqlResolvedSource(string ConnectionString,IReadOnlyList<string> Schemas,IReadOnlyCollection<string> Tables);
internal static class SqlSourcePolicy
{
    private static readonly string[] PastilTables=["AnalyticsEligibleVendors","AnalyticsProductCatalog","AnalyticsProductPurchases","AnalyticsServiceBookings","AnalyticsVendorProducts","AnalyticsLinkPurchases","ShopPayments","ShopRefunds"];
    public static Result<SqlResolvedSource> Resolve(string project,SqlSourceSpec? source,SqlBiOptions options,PastilOptions pastil)
    {
        if(!SqlQueryRules.ValidSource(source))return Denied("invalid_sql_source");
        if(source is null&&(project!="pastil"||string.IsNullOrWhiteSpace(pastil.ConnectionString)))return Denied("sql_source_not_configured");
        try
        {
            var builder=new SqlConnectionStringBuilder(source?.ConnectionString??pastil.ConnectionString);
            if(builder.ColumnEncryptionSetting!=SqlConnectionColumnEncryptionSetting.Disabled||builder.IntegratedSecurity||builder.UserInstance||!string.IsNullOrEmpty(builder.AttachDBFilename)||!string.IsNullOrEmpty(builder.FailoverPartner)||string.IsNullOrWhiteSpace(builder.UserID)||string.IsNullOrEmpty(builder.Password)||string.IsNullOrWhiteSpace(builder.InitialCatalog)||builder.UserID.Equals("sa",StringComparison.OrdinalIgnoreCase)||builder.Authentication is not(SqlAuthenticationMethod.NotSpecified or SqlAuthenticationMethod.SqlPassword))return Denied("sql_source_not_allowed");
            var approved=source is null?null:options.ApprovedSources().FirstOrDefault(item=>item is not null&&item.Project==project&&string.Equals(item.Server,builder.DataSource,StringComparison.OrdinalIgnoreCase)&&string.Equals(item.Database,builder.InitialCatalog,StringComparison.Ordinal)&&item.Schemas is not null&&source.Schemas!.All(schema=>item.Schemas.Contains(schema,StringComparer.Ordinal)));
            if(source is not null&&(builder.Encrypt==SqlConnectionEncryptOption.Optional||approved is null||approved.Objects is not {Length:>0 and <=100}))return Denied("sql_source_not_allowed");
            builder.ApplicationIntent=ApplicationIntent.ReadOnly;builder.ConnectTimeout=10;builder.ConnectRetryCount=0;builder.Enlist=false;builder.Pooling=false;
            return Result<SqlResolvedSource>.Success(new(builder.ConnectionString,source?.Schemas??["tarantula"],source is null?PastilTables.Select(table=>"tarantula."+table).ToArray():approved!.Objects));
        }
        catch(ArgumentException){return Denied("invalid_sql_source");}
    }
    private static Result<SqlResolvedSource> Denied(string code)=>Result<SqlResolvedSource>.Failure(code=="invalid_sql_source"?ErrorKind.Validation:ErrorKind.Forbidden,code,"Source is not approved for readonly exploration.");
}
