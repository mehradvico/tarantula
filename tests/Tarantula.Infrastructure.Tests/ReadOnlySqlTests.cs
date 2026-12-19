using Tarantula.Infrastructure.Reporting;
namespace Tarantula.Infrastructure.Tests;
public sealed class ReadOnlySqlTests
{
    private static string? Parse(string sql,string[]? parameters=null)=>ReadOnlySql.Compile(sql,["analytics"],["analytics.Orders","analytics.Items"],parameters??[],100);
    [Theory]
    [InlineData("SELECT COUNT_BIG(*) AS orders FROM analytics.Orders")]
    [InlineData("SELECT id, SUM(amount) AS total FROM analytics.Orders WHERE id >= @minimum GROUP BY id ORDER BY total DESC")]
    [InlineData("WITH first AS (SELECT id FROM analytics.Orders) SELECT COUNT(*) FROM first")]
    [InlineData("SELECT o.id,i.name FROM analytics.Orders o INNER JOIN analytics.Items i ON i.id=o.id WHERE i.name LIKE @name")]
    [InlineData("SELECT 'DROP TABLE anything; --not code' AS description FROM analytics.Orders /* comment */")]
    [InlineData("SELECT CASE WHEN amount > 0 THEN amount ELSE 0 END AS value FROM [analytics].[Orders]")]
    public void Approved_selects_are_parsed_and_receive_only_trusted_limits(string sql)
    {
        var parameters=sql.Contains("@minimum",StringComparison.Ordinal)?new[]{"minimum"}:sql.Contains("@name",StringComparison.Ordinal)?new[]{"name"}:[];
        var compiled=Parse(sql,parameters);Assert.NotNull(compiled);Assert.Contains("MAXDOP 1",compiled);Assert.Contains("LOCK_TIMEOUT",compiled);
    }
    [Theory]
    [InlineData("SELECT * INTO analytics.NewTable FROM analytics.Orders")]
    [InlineData("SELECT 1; DELETE FROM analytics.Orders")]
    [InlineData("WITH first AS (SELECT id FROM analytics.Orders) DELETE FROM first")]
    [InlineData("EXEC('SELECT 1')")]
    [InlineData("SELECT NEXT VALUE FOR analytics.Serial")]
    [InlineData("SELECT * FROM OPENROWSET('SQLNCLI','server','SELECT 1')")]
    [InlineData("SELECT * FROM OtherDatabase.analytics.Orders")]
    [InlineData("SELECT * FROM [server].[database].[analytics].[Orders]")]
    [InlineData("SELECT analytics.SideEffect(id) FROM analytics.Orders")]
    [InlineData("SELECT * FROM analytics.Orders WITH (UPDLOCK)")]
    [InlineData("SELECT * FROM analytics.Orders OPTION (MAXDOP 99)")]
    [InlineData("SELECT * FROM dbo.Orders")]
    [InlineData("SELECT * FROM analytics.orders")]
    [InlineData("SELECT * FROM analytics.Unlisted")]
    [InlineData("SELECT @@SERVERNAME")]
    [InlineData("SELECT @target=id FROM analytics.Orders")]
    [InlineData("SELECT * FROM analytics.Orders FOR XML AUTO")]
    [InlineData("SELECT * FROM analytics.Orders; WAITFOR DELAY '00:00:10'")]
    [InlineData("SELECT IDENT_CURRENT('analytics.Orders')")]
    [InlineData("SELECT * FROM analytics.Orders TABLESAMPLE (100 PERCENT)")]
    public void Mutating_external_unknown_or_privileged_syntax_fails_closed(string sql)=>Assert.Null(Parse(sql));
    [Fact]
    public void Parameter_names_are_bound_exactly_and_cannot_collide_with_internal_values()
    {
        Assert.NotNull(Parse("SELECT id FROM analytics.Orders WHERE id=@id",["id"]));
        Assert.Null(Parse("SELECT id FROM analytics.Orders WHERE id=@id"));
        Assert.Null(Parse("SELECT id FROM analytics.Orders",["unused"]));
        Assert.Null(Parse("SELECT id FROM analytics.Orders WHERE id=@id",["id","id"]));
        Assert.Null(Parse("SELECT @__tk_limit",["__tk_limit"]));
    }
    [Fact]
    public void Resource_budgets_and_empty_or_malformed_statements_are_rejected_before_recursive_parse()
    {
        Assert.Null(Parse(""));Assert.Null(Parse("SELECT 'unterminated"));Assert.Null(Parse("SELECT "+string.Join("+",Enumerable.Repeat("1",300))));Assert.Null(Parse(new string('x',12001)));
        Assert.Null(Parse("SELECT "+new string('(',33)+"1"+new string(')',33)));
        Assert.Null(ReadOnlySql.Compile("SELECT 1",["analytics"],[],[],1001));
        Assert.NotNull(Parse("SELECT '(((((((((((((((((((((((((((((((((((((((((' AS literal"));
    }
}
