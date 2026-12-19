using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Tarantula.Application.Reporting;
using Tarantula.Infrastructure.ClickHouse;
using Tarantula.Infrastructure.Pastil;
using Tarantula.Infrastructure.Reporting;
namespace Tarantula.Infrastructure.Tests;
public sealed class BiSqlServerFixtureTests
{
    [BiLocalSqlFact]
    public async Task Business_queries_group_actual_facts_without_double_counting_orders_or_service_kinds()
    {
        // Hardcoded local-only fixture; no deployed connection string is read.
        const string masterText="Server=(localdb)\\MSSQLLocalDB;Database=master;Integrated Security=true;TrustServerCertificate=true;Connect Timeout=15";
        var database=$"tk_bi_{Guid.NewGuid():N}";
        await using var master=new SqlConnection(masterText);await master.OpenAsync();
        await Execute(master,$"CREATE DATABASE [{database}]");
        var text=new SqlConnectionStringBuilder(masterText){InitialCatalog=database}.ConnectionString;
        try
        {
            await using(var connection=new SqlConnection(text))
            {
                await connection.OpenAsync();await Execute(connection,"CREATE SCHEMA tarantula");
                await Execute(connection,"""
                    CREATE TABLE tarantula.AnalyticsProductPurchases(OrderId bigint,PaidAt datetime2,ProductId bigint,ProductName nvarchar(200),Quantity int);
                    CREATE TABLE tarantula.AnalyticsServiceBookings(VendorKind int,ReserveId bigint,VendorId bigint,VendorName nvarchar(200),ServiceId bigint,ServiceName nvarchar(200),PackageId bigint,PackageName nvarchar(200),CreatedAt datetime2,IsPaid bit,IsCancelled bit);
                    INSERT tarantula.AnalyticsProductPurchases VALUES(1,'2026-11-20T20:29:59',10,N'نام تکراری %_[',2),(1,'2026-11-20T20:29:59',11,N'نام تکراری',1),(2,'2026-11-20T20:30:01',10,N'نام تکراری %_[',3),(3,'2026-11-22T00:00:00',10,N'نام تکراری %_[',99);
                    INSERT tarantula.AnalyticsServiceBookings VALUES
                    (2,1,20,N'نام یکسان',30,N'خدمت',40,N'بسته۱','2026-11-20T20:29:59',1,0),
                    (2,1,20,N'نام یکسان',30,N'خدمت',41,N'بسته۲','2026-11-20T20:29:59',1,0),
                    (3,1,20,N'نام یکسان',30,N'خدمت',40,N'بسته۱','2026-11-20T20:30:01',1,0),
                    (4,2,20,N'نام یکسان',30,N'خدمت',40,N'بسته۱','2026-11-20T20:30:01',0,0),
                    (5,3,20,N'نام یکسان',30,N'خدمت',40,N'بسته۱','2026-11-20T20:30:01',1,1);
                    """);
            }
            var reader=new BiReportReader(new HttpFactory(),Options.Create(new ClickHouseOptions()),Options.Create(new PastilOptions{ConnectionString=text}),NullLogger<BiReportReader>.Instance);
            var at=new DateTimeOffset(2026,11,21,23,0,0,TimeSpan.Zero);
            var query=new BiQuerySpec("product_sales",7,[],["orders","units"],[],"orders");
            var total=await reader.ReadAsync("pastil",query,at,default);Assert.True(total.Available);var row=Assert.Single(total.Rows);Assert.Equal(2,row.Measures["orders"]);Assert.Equal(6,row.Measures["units"]);
            var products=await reader.ReadAsync("pastil",query with{Dimensions=["product"]},at,default);Assert.Equal(2,products.Rows.Count);Assert.Equal(3,products.Rows.Sum(r=>r.Measures["orders"]));
            var days=await reader.ReadAsync("pastil",query with{Dimensions=["day"],SortBy="day",Descending=false},at,default);Assert.Equal(new[]{"2026-11-20","2026-11-21"},days.Rows.Select(r=>r.Dimensions["day"]));
            var having=await reader.ReadAsync("pastil",query with{Dimensions=["product"],Filters=[new("orders","gte","2")]},at,default);Assert.Single(having.Rows);
            var literal=await reader.ReadAsync("pastil",query with{Filters=[new("product","contains","%_[")]},at,default);Assert.Equal(5,Assert.Single(literal.Rows).Measures["units"]);
            var bookings=await reader.ReadAsync("pastil",new("service_bookings",7,[],["bookings"],[],"bookings"),at,default);Assert.Equal(2,Assert.Single(bookings.Rows).Measures["bookings"]);
            var vendors=await reader.ReadAsync("pastil",new("service_bookings",7,["vendor"],["bookings"],[],"bookings"),at,default);Assert.Equal(2,vendors.Rows.Count);Assert.All(vendors.Rows,r=>Assert.Equal(1,r.Measures["bookings"]));
            Assert.False((await reader.ReadAsync("other",query,at,default)).Available);
        }
        finally
        {
            // Only this generated local database is removed, never a user/deployed database.
            Assert.StartsWith("tk_bi_",database,StringComparison.Ordinal);Assert.Equal(38,database.Length);
            await Execute(master,$"ALTER DATABASE [{database}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [{database}]");
        }
    }
    private static async Task Execute(SqlConnection connection,string sql){await using var command=new SqlCommand(sql,connection){CommandTimeout=20};await command.ExecuteNonQueryAsync();}
    private sealed class HttpFactory:IHttpClientFactory{public HttpClient CreateClient(string name)=>new();}
}
public sealed class BiLocalSqlFactAttribute:FactAttribute
{public BiLocalSqlFactAttribute(){if(Environment.GetEnvironmentVariable("TARANTULA_TEST_LOCAL_SQL")!="1")Skip="Opt-in local-only SQL Server fixture.";}}
