using System.Text.RegularExpressions;
using Microsoft.Data.SqlClient;
namespace Tarantula.Ingest.Api.Platform;
public sealed class AppAuthOptions
{
    public const string Section="Tarantula:AppAuth";
    public bool Enabled{get;set;}
    public string ProjectId{get;set;}="pastil";
    public string ConnectionString{get;set;}="";
    public string AdminKey{get;set;}="";
    public string KeyDirectory{get;set;}="";
    public string[] AllowedOrigins{get;set;}=[];
    public string? ConfigurationError(IConfiguration configuration)
    {
        if(!Enabled)return "app_auth_disabled";
        if(!Regex.IsMatch(ProjectId,@"\A[A-Za-z0-9_-]{1,80}\z")||AdminKey.Length<32||AdminKey.Length>256||string.IsNullOrWhiteSpace(KeyDirectory)||!Path.IsPathFullyQualified(KeyDirectory))return "app_auth_configuration_missing";
        if(AllowedOrigins.Length>10||AllowedOrigins.Any(value=>!Uri.TryCreate(value,UriKind.Absolute,out var uri)||uri.Scheme!="https"||uri.GetLeftPart(UriPartial.Authority)!=value))return "app_auth_configuration_invalid";
        if(configuration.GetSection("Tarantula:Projects:Items").GetChildren().Any(project=>project["ReadKey"]==AdminKey||project["WriteKey"]==AdminKey))return "app_auth_admin_key_not_distinct";
        try{var value=new SqlConnectionStringBuilder(ConnectionString);if(string.IsNullOrWhiteSpace(value.DataSource)||!value.InitialCatalog.StartsWith("TarantulaAuth_",StringComparison.OrdinalIgnoreCase)||value.TrustServerCertificate||!value.Encrypt.Equals(SqlConnectionEncryptOption.Mandatory)&&!value.Encrypt.Equals(SqlConnectionEncryptOption.Strict)||value.UserID.Equals("sa",StringComparison.OrdinalIgnoreCase)||value.AttachDBFilename.Length>0)return "app_auth_dedicated_database_required";
            var pastil=configuration["Pastil:ConnectionString"];if(!string.IsNullOrWhiteSpace(pastil)&&new SqlConnectionStringBuilder(pastil).InitialCatalog.Equals(value.InitialCatalog,StringComparison.OrdinalIgnoreCase))return "app_auth_dedicated_database_required";
        }catch(ArgumentException){return "app_auth_configuration_invalid";}
        return null;
    }
    public string BoundedConnectionString(){var value=new SqlConnectionStringBuilder(ConnectionString){ConnectTimeout=5,MaxPoolSize=4,MinPoolSize=0,ApplicationName="Tarantula.AppAuth",ApplicationIntent=ApplicationIntent.ReadWrite};return value.ConnectionString;}
}
