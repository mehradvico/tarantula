using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Tarantula.Application.Abstractions;

namespace Tarantula.Infrastructure.Pastil;

/// <summary>Reads only the approved, non-personal payment and refund views.</summary>
public sealed class PastilVerifiedCommerceReader(
    IOptions<PastilOptions> options,
    ILogger<PastilVerifiedCommerceReader> logger) : IVerifiedCommerceReader
{
    private readonly PastilOptions _options = options.Value;

    public async Task<VerifiedCommerceData?> GetAsync(int days, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(_options.ConnectionString)) return null;
        try
        {
            await using var connection = new SqlConnection(_options.ConnectionString);
            await connection.OpenAsync(cancellationToken);

            var (purchases, purchaseValue) = await TotalsAsync(connection, """
                SELECT COUNT_BIG(*), COALESCE(SUM(AmountPaid), 0)
                FROM tarantula.ShopPayments
                WHERE AppliedAt >= DATEADD(day, -@days, SYSUTCDATETIME())
                """, days, _options.CommandTimeoutSeconds, cancellationToken);
            var (refunds, refundValue) = await TotalsAsync(connection, """
                SELECT COUNT_BIG(*), COALESCE(SUM(Amount), 0)
                FROM tarantula.ShopRefunds
                WHERE CreatedAt >= DATEADD(day, -@days, SYSUTCDATETIME())
                """, days, _options.CommandTimeoutSeconds, cancellationToken);
            return new VerifiedCommerceData(purchases, refunds, purchaseValue, refundValue);
        }
        catch (SqlException exception) when (!cancellationToken.IsCancellationRequested)
        {
            logger.LogWarning(exception, "Verified shop commerce is unavailable from the read-only Pastil views.");
            return null;
        }
    }

    private static async Task<(long Count, double Amount)> TotalsAsync(
        SqlConnection connection, string sql, int days, int timeout, CancellationToken cancellationToken)
    {
        await using var command = connection.CreateCommand();
        command.CommandText = sql;
        command.CommandTimeout = timeout;
        command.Parameters.Add(new SqlParameter("@days", System.Data.SqlDbType.Int) { Value = days });
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        await reader.ReadAsync(cancellationToken);
        return (reader.GetInt64(0), Convert.ToDouble(reader.GetValue(1), System.Globalization.CultureInfo.InvariantCulture));
    }
}
