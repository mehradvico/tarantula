using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Tarantula.Application.Business;
using Tarantula.Infrastructure.Pastil;
using Tarantula.Infrastructure.Projects;

namespace Tarantula.Infrastructure.Tests;

public sealed class BusinessHistoryReaderTests
{
    [Theory]
    [InlineData("users", "HistoryUsers")]
    [InlineData("orders", "HistoryOrders")]
    [InlineData("bookings", "HistoryBookings")]
    [InlineData("payments", "HistoryPayments")]
    public void Approved_view_sql_has_parameterized_binary_keyset_and_cursor_independent_aggregates(string dataset, string view)
    {
        var sql = PastilBusinessHistoryReader.SqlFor(dataset);
        Assert.Contains("FROM tarantula." + view, sql);
        Assert.Contains("RecordId COLLATE Latin1_General_100_BIN2 > @after COLLATE Latin1_General_100_BIN2", sql);
        Assert.Contains("ORDER BY RecordId COLLATE Latin1_General_100_BIN2", sql);
        Assert.DoesNotContain("@after", sql[..sql.IndexOf(';')]);
        Assert.Contains("SELECT TOP (@limit)", sql);
        Assert.Contains("MAX_GRANT_PERCENT=5", sql);
        Assert.DoesNotContain("MarketingConversions", sql);
    }
    [Fact]
    public void Arbitrary_dataset_cannot_become_a_SQL_identifier() =>
        Assert.Throws<ArgumentOutOfRangeException>(() => PastilBusinessHistoryReader.SqlFor("HistoryUsers;DROP TABLE dbo.Users"));

    [Fact]
    public async Task Other_project_and_disconnected_source_fail_before_connection_or_identity_access()
    {
        var reader = new PastilBusinessHistoryReader(Options.Create(new PastilOptions()),
            Options.Create(new ProjectsOptions()), NullLogger<PastilBusinessHistoryReader>.Instance);
        var filter = new BusinessHistoryFilter("users", null, null, null, null, 100);
        Assert.Equal("project_not_connected", (await reader.GetAsync("other", filter, default)).Error!.Code);
        Assert.Equal("business_not_connected", (await reader.GetAsync("pastil", filter, default)).Error!.Code);
    }
}
