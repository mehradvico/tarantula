using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Tarantula.Application.Reporting;
using Tarantula.Infrastructure.Pastil;
using Tarantula.Infrastructure.Reporting;
namespace Tarantula.Infrastructure.Tests;
public sealed class SqlExplorerFixtureTests
{
    [BiLocalSqlFact]
    public async Task Actual_readonly_permissions_parameters_exact_values_and_lob_limits_are_enforced()
    {
        const string masterText="Server=(localdb)\\MSSQLLocalDB;Database=master;Integrated Security=true;TrustServerCertificate=true;Pooling=false";
        var database="tk_sql_"+Guid.NewGuid().ToString("N");await using var master=new SqlConnection(masterText);await master.OpenAsync();await Execute(master,$"CREATE DATABASE [{database}]");
        var windowsText=new SqlConnectionStringBuilder(masterText){InitialCatalog=database}.ConnectionString;
        try
        {
            await using(var seed=new SqlConnection(windowsText))
            {
                await seed.OpenAsync();await Execute(seed,"CREATE SCHEMA analytics");
                await Execute(seed,"CREATE TABLE analytics.Orders(id bigint,amount decimal(38,10),description nvarchar(max)); INSERT analytics.Orders VALUES(1,9007199254740993.1234567890,REPLICATE(CAST(N'آ' AS nvarchar(max)),5000)),(2,NULL,NULL); CREATE USER tk_reader WITHOUT LOGIN; CREATE USER tk_writer WITHOUT LOGIN; GRANT SELECT ON SCHEMA::analytics TO tk_reader; GRANT SELECT,UPDATE ON SCHEMA::analytics TO tk_writer;");
            }
            var advertised=new SqlConnectionStringBuilder(windowsText){IntegratedSecurity=false,UserID="tk_reader",Password="fixture"};
            var options=Options.Create(new SqlBiOptions{AllowedSources=[new(){Project="fixture",Server=advertised.DataSource,Database=advertised.InitialCatalog,Schemas=["analytics"],Objects=["analytics.Orders"]}]});
            var evidence="";
            async Task<SqlConnection> Open(string text,CancellationToken ct)
            {
                var user=new SqlConnectionStringBuilder(text).UserID;Assert.Contains(user,new[]{"tk_reader","tk_writer"});
                var connection=new SqlConnection(windowsText);await connection.OpenAsync(ct);await Execute(connection,"EXECUTE AS USER = N'"+user+"'");using var inspect=new SqlCommand("SELECT CONCAT(\'sysadmin=\',IS_SRVROLEMEMBER(\'sysadmin\'),\';dbowner=\',IS_MEMBER(\'db_owner\'))",connection);evidence=Convert.ToString(await inspect.ExecuteScalarAsync(ct))??"null";
                using var permissions=new SqlCommand("SELECT 'server:'+permission_name FROM sys.fn_my_permissions(NULL,'SERVER') UNION ALL SELECT 'db:'+permission_name FROM sys.fn_my_permissions(NULL,'DATABASE') UNION ALL SELECT 'object:'+permission_name FROM sys.fn_my_permissions('analytics.Orders','OBJECT')",connection);
                using var values=await permissions.ExecuteReaderAsync(ct);while(await values.ReadAsync(ct))evidence+=";"+values.GetString(0);return connection;
            }
            var reader=new ReadOnlySqlReader(options,Options.Create(new PastilOptions()),NullLogger<ReadOnlySqlReader>.Instance,Open);
            var source=new SqlSourceSpec(advertised.ConnectionString,["analytics"]);
            var schema=await reader.ProbeAsync("fixture",source,default);Assert.True(schema.IsSuccess,schema.Error?.Code+"; "+evidence);Assert.Equal("Orders",Assert.Single(schema.Value!.Tables).Name);
            var query=new SqlQuerySpec(source,"SELECT id,amount,description FROM analytics.Orders WHERE id >= @minimum ORDER BY id",[new("minimum","number","1")],10);
            var result=await reader.QueryAsync("fixture",query,default);Assert.True(result.IsSuccess,result.Error?.Code);Assert.Equal("9007199254740993.1234567890",result.Value!.Rows[0][1]);Assert.Equal(4000,result.Value.Rows[0][2]!.Length);Assert.True(result.Value.TruncatedCells);Assert.Null(result.Value.Rows[1][1]);
            var arithmetic=await reader.QueryAsync("fixture",new(source,"SELECT @n + CAST(0.1 AS decimal(2,1)) AS amount",[new("n","number","1")],10),default);Assert.True(arithmetic.IsSuccess,arithmetic.Error?.Code);Assert.Equal("1.1",arithmetic.Value!.Rows[0][0]);
            var capped=await reader.QueryAsync("fixture",query with{Limit=1},default);Assert.Single(capped.Value!.Rows);Assert.True(capped.Value.Truncated);
            Assert.False((await reader.QueryAsync("fixture",query with{Sql="SELECT * INTO analytics.Bad FROM analytics.Orders",Parameters=[]},default)).IsSuccess);
            advertised.UserID="tk_writer";var writer=await reader.ProbeAsync("fixture",new(advertised.ConnectionString,["analytics"]),default);Assert.Equal("sql_source_not_readonly",writer.Error!.Code);
            await using var denied=new SqlConnection(windowsText);await denied.OpenAsync();await Execute(denied,"EXECUTE AS USER = N'tk_reader'");await Assert.ThrowsAsync<SqlException>(()=>Execute(denied,"UPDATE analytics.Orders SET id=3"));
        }
        finally{Assert.StartsWith("tk_sql_",database,StringComparison.Ordinal);Assert.Equal(39,database.Length);await Execute(master,$"ALTER DATABASE [{database}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [{database}]");}
    }
    [BiLocalSqlFact]
    public async Task Schema_discovery_does_not_approve_unvetted_views_that_hide_functions()
    {
        const string masterText="Server=(localdb)\\MSSQLLocalDB;Database=master;Integrated Security=true;TrustServerCertificate=true;Pooling=false";
        var database="tk_sql_"+Guid.NewGuid().ToString("N");await using var master=new SqlConnection(masterText);await master.OpenAsync();await Execute(master,$"CREATE DATABASE [{database}] COLLATE Latin1_General_100_CS_AS");
        var text=new SqlConnectionStringBuilder(masterText){InitialCatalog=database}.ConnectionString;
        try
        {
            await using(var seed=new SqlConnection(text))
            {await seed.OpenAsync();await Execute(seed,"CREATE SCHEMA analytics");await Execute(seed,"CREATE TABLE analytics.Orders(id int); CREATE TABLE analytics.orders(id int)");await Execute(seed,"CREATE FUNCTION analytics.Hidden() RETURNS int AS BEGIN RETURN 7 END");await Execute(seed,"CREATE VIEW analytics.HiddenView AS SELECT analytics.Hidden() AS value");await Execute(seed,"CREATE USER tk_reader WITHOUT LOGIN; GRANT SELECT ON SCHEMA::analytics TO tk_reader");}
            var advertised=new SqlConnectionStringBuilder(text){IntegratedSecurity=false,UserID="tk_reader",Password="fixture"};
            async Task<SqlConnection> Open(string ignored,CancellationToken ct){var connection=new SqlConnection(text);await connection.OpenAsync(ct);await Execute(connection,"EXECUTE AS USER = N'tk_reader'");return connection;}
            var reader=new ReadOnlySqlReader(Options.Create(new SqlBiOptions{AllowedSources=[new(){Project="fixture",Server=advertised.DataSource,Database=advertised.InitialCatalog,Schemas=["analytics"],Objects=["analytics.Orders"]}]}),Options.Create(new PastilOptions()),NullLogger<ReadOnlySqlReader>.Instance,Open);
            var source=new SqlSourceSpec(advertised.ConnectionString,["analytics"]);
            var schema=await reader.ProbeAsync("fixture",source,default);Assert.True(schema.IsSuccess,schema.Error?.Code);Assert.DoesNotContain(schema.Value!.Tables,table=>table.Name=="HiddenView");Assert.DoesNotContain(schema.Value.Tables,table=>table.Name=="orders");
            var query=await reader.QueryAsync("fixture",new(source,"SELECT * FROM analytics.HiddenView",[],10),default);Assert.Equal("sql_not_allowed",query.Error!.Code);
        }
        finally{Assert.StartsWith("tk_sql_",database,StringComparison.Ordinal);await Execute(master,$"ALTER DATABASE [{database}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [{database}]");}
    }
    private static async Task Execute(SqlConnection connection,string sql){using var command=new SqlCommand(sql,connection){CommandTimeout=20};await command.ExecuteNonQueryAsync();}
}
