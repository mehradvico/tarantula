using System.Data;
using Microsoft.Data.SqlClient;
namespace Tarantula.Infrastructure.Marketing;
/// <summary>Public operational codes contain no SQL text, object names, server names or credentials.</summary>
public static class MarketingFinancialDiagnostics
{
    public static string ForSqlNumber(int number) => number switch
    {
        208 => "sql_view_missing",
        207 => "sql_column_missing",
        229 or 230 => "sql_permission_denied",
        18456 => "sql_login_failed",
        -2 => "sql_timeout",
        4060 or 916 => "sql_database_unavailable",
        53 or 64 or 233 or 10053 or 10054 or 10060 or 11001 => "sql_connection_failed",
        245 or 248 or 8114 or 8115 => "sql_data_type_error",
        4413 or 4502 => "sql_view_invalid",
        _ => "sql_read_failed"
    };
    public static string ForException(Exception error) => error switch
    {
        SqlException sql => ForSqlNumber(sql.Number),
        TimeoutException => "sql_timeout",
        DataException or FormatException or OverflowException or InvalidCastException => "commerce_mapping_failed",
        _ => "commerce_read_failed"
    };
}
