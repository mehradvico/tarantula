using Tarantula.Application.Reporting;
using Tarantula.Infrastructure.Reporting;
namespace Tarantula.Infrastructure.Tests;
public sealed class BiSqlPlanTests
{
    private static readonly DateTimeOffset At=new(2026,11,22,12,0,0,TimeSpan.Zero);
    [Theory]
    [InlineData("events","page","events")]
    [InlineData("product_sales","product","orders")]
    [InlineData("service_bookings","vendor","bookings")]
    public void User_filter_values_are_bound_instead_of_becoming_SQL(string dataset,string dimension,string measure)
    {
        const string attack="a' OR 1=1 -- %_[";
        var spec=new BiQuerySpec(dataset,30,[dimension],[measure],[new(dimension,"contains",attack)],measure,true,17);
        var plan=BiQuerySql.Build(spec,"pastil",At,"fixture.events");
        Assert.DoesNotContain(attack,plan.Text);Assert.Equal(attack.ToLowerInvariant(),plan.Parameters["f0"]);
        Assert.Equal(18,Convert.ToInt32(plan.Parameters["take"]));
        Assert.Contains(dataset=="events"?"positionUTF8":"CHARINDEX",plan.Text);
        Assert.Contains(dataset=="events"?"max_memory_usage=134217728":"MAXDOP 1",plan.Text);
    }
    [Fact]
    public void Having_filters_use_the_aggregate_expression_and_unique_keys_are_composite()
    {
        var plan=BiQuerySql.Build(new("service_bookings",7,["kind"],["bookings"],[new("bookings","gte","2")],"bookings"),"pastil",At,"fixture.events");
        Assert.Contains("HAVING",plan.Text);Assert.Contains("COUNT_BIG(DISTINCT CONCAT(VendorKind,':',ReserveId))",plan.Text);
        Assert.Contains("IsPaid = 1 AND IsCancelled = 0",plan.Text);Assert.Equal(2L,plan.Parameters["f0"]);
        var events=BiQuerySql.Build(new("events",7,[],["sessions"],[],"sessions"),"demo",At,"fixture.events");
        Assert.Contains("tuple(anonymous_id,session_id)",events.Text);Assert.DoesNotContain("GROUP BY",events.Text);
        Assert.Equal("demo",events.Parameters["project"]);
        Assert.Contains("cancel_http_readonly_queries_on_client_close=1",events.Text);
    }
    [Fact]
    public void Identifiers_and_table_names_never_accept_unvalidated_text()
    {
        Assert.Throws<ArgumentException>(()=>BiQuerySql.Build(new("events",7,["password"],["events"],[],"events"),"demo",At,"fixture.events"));
        Assert.Throws<ArgumentException>(()=>BiQuerySql.Build(new("events",7,[],["events"],[],"events"),"demo",At,"events;DROP TABLE events"));
    }
    [Theory]
    [InlineData("events","events")]
    [InlineData("product_sales","orders")]
    [InlineData("service_bookings","bookings")]
    public void Calendar_ranges_use_inclusive_Tehran_days_and_an_exclusive_next_day_bound(string dataset,string measure)
    {
        var spec=new BiQuerySpec(dataset,7,["day"],[measure],[],"day",From:"2026-01-01",To:"2026-01-03",GroupBy:"month");
        var plan=BiQuerySql.Build(spec,"pastil",At,"fixture.events");
        if(dataset=="events")
        {
            Assert.Equal("2025-12-31 20:30:00.000",plan.Parameters["start"]);Assert.Equal("2026-01-03 20:30:00.000",plan.Parameters["end"]);
            Assert.Contains("received_at < toDateTime64",plan.Text);Assert.Contains("toStartOfMonth",plan.Text);Assert.Contains("project_id",plan.Text);
        }
        else
        {
            Assert.Equal(new DateTime(2025,12,31,20,30,0,DateTimeKind.Utc),plan.Parameters["start"]);Assert.Equal(new DateTime(2026,1,3,20,30,0,DateTimeKind.Utc),plan.Parameters["end"]);
            Assert.Contains(" < @end",plan.Text);Assert.Contains("DATEFROMPARTS",plan.Text);Assert.Contains("Iran Standard Time",plan.Text);
        }
        Assert.DoesNotContain("2026-01-03",plan.Text);
    }
    [Fact]
    public void Saturday_week_buckets_do_not_change_original_day_filters_or_allow_unapproved_identifiers()
    {
        var query=new BiQuerySpec("events",30,["day","event","page","referrer","country"],["events"],[new("day","eq","2026-01-01")],"day",GroupBy:"week");
        var plan=BiQuerySql.Build(query,"pastil",At,"fixture.events");
        Assert.Contains("subtractDays",plan.Text);Assert.Contains("toDayOfWeek",plan.Text);Assert.Contains(" AS d4",plan.Text);Assert.Equal("2026-01-01",plan.Parameters["f0"]);
        var sql=BiQuerySql.Build(new("service_bookings",30,["day","kind","vendor","service","package"],["bookings"],[],"day",GroupBy:"week"),"pastil",At,"fixture.events");
        Assert.Contains("19000106",sql.Text);Assert.Contains(" AS d4",sql.Text);Assert.Contains("IsPaid = 1 AND IsCancelled = 0",sql.Text);
        Assert.Throws<ArgumentException>(()=>BiQuerySql.Build(query with{GroupBy="month);DROP"},"pastil",At,"fixture.events"));
    }
}
