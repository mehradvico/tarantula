using System.Data;
using Tarantula.Infrastructure.Marketing;
namespace Tarantula.Infrastructure.Tests;
public sealed class MarketingFinancialDiagnosticsTests
{
    [Theory]
    [InlineData(208,"sql_view_missing")]
    [InlineData(207,"sql_column_missing")]
    [InlineData(229,"sql_permission_denied")]
    [InlineData(18456,"sql_login_failed")]
    [InlineData(-2,"sql_timeout")]
    [InlineData(4060,"sql_database_unavailable")]
    [InlineData(53,"sql_connection_failed")]
    [InlineData(8114,"sql_data_type_error")]
    [InlineData(4413,"sql_view_invalid")]
    [InlineData(99999,"sql_read_failed")]
    public void Financial_failures_are_actionable_without_revealing_connection_details(int number,string expected)
        => Assert.Equal(expected,MarketingFinancialDiagnostics.ForSqlNumber(number));
    [Fact] public void Raw_error_messages_never_reach_public_source_status()
    {
        const string secret="Server=private;User ID=private;Password=do-not-display;SELECT confidential";
        foreach(var error in new Exception[]{new InvalidOperationException(secret),new DataException(secret),new FormatException(secret),new OverflowException(secret)})
        {var code=MarketingFinancialDiagnostics.ForException(error);Assert.DoesNotContain("private",code);Assert.DoesNotContain("SELECT",code);Assert.DoesNotContain("Password",code);}
        Assert.Equal("commerce_mapping_failed",MarketingFinancialDiagnostics.ForException(new InvalidCastException(secret)));
    }
}
