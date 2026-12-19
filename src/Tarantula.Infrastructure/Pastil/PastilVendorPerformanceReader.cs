using System.Text.Json;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Tarantula.Application.Abstractions;

namespace Tarantula.Infrastructure.Pastil;

public sealed class PastilVendorPerformanceReader(IOptions<PastilOptions> options,
    ILogger<PastilVendorPerformanceReader> logger) : IVendorPerformanceReader
{
    private readonly PastilOptions _options = options.Value;

    public async Task<StorePerformanceData> GetStoreAsync(int days, IReadOnlyList<ProductActivity> activity, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(_options.ConnectionString)) return new(false, [], []);
        try
        {
            await using var connection = new SqlConnection(_options.ConnectionString);
            await connection.OpenAsync(cancellationToken);
            var catalog = new List<ProductCatalogEntry>();
            await using (var command = Command(connection, """
                SELECT CAST(ProductId AS varchar(20)), CAST(ProductItemId AS varchar(20)), ProductName, CAST(VendorId AS varchar(20))
                FROM tarantula.AnalyticsProductCatalog
                WHERE ProductId IN (SELECT TRY_CONVERT(bigint, value) FROM OPENJSON(@products))
                   OR ProductItemId IN (SELECT TRY_CONVERT(bigint, value) FROM OPENJSON(@offers))
                """))
            {
                command.Parameters.Add(new SqlParameter("@products", System.Data.SqlDbType.NVarChar, -1)
                { Value = JsonSerializer.Serialize(activity.Where(r => r.ReferenceKind == "product").Select(r => r.ReferenceId).Distinct()) });
                command.Parameters.Add(new SqlParameter("@offers", System.Data.SqlDbType.NVarChar, -1)
                { Value = JsonSerializer.Serialize(activity.Where(r => r.ReferenceKind == "product_item").Select(r => r.ReferenceId).Distinct()) });
                await using var rows = await command.ExecuteReaderAsync(cancellationToken);
                while (await rows.ReadAsync(cancellationToken)) catalog.Add(new(rows.GetString(0), rows.GetString(1), rows.GetString(2), rows.GetString(3)));
            }
            var sales = new List<ProductSales>();
            await using (var command = Command(connection, """
                SELECT CAST(ProductId AS varchar(20)), MAX(ProductName), COUNT(DISTINCT OrderId), SUM(CAST(Quantity AS bigint))
                FROM tarantula.AnalyticsProductPurchases
                WHERE PaidAt >= DATEADD(day, -@days, SYSUTCDATETIME())
                GROUP BY ProductId
                """, days))
            {
                await using var rows = await command.ExecuteReaderAsync(cancellationToken);
                while (await rows.ReadAsync(cancellationToken))
                    sales.Add(new(rows.GetString(0), rows.GetString(1), Convert.ToInt64(rows.GetValue(2)), rows.GetInt64(3)));
            }
            return new(true, catalog, sales);
        }
        catch (SqlException error) when (!cancellationToken.IsCancellationRequested)
        {
            logger.LogWarning(error, "The read-only product analytics views are unavailable.");
            return new(false, [], []);
        }
    }

    public async Task<ServicePerformanceData> GetServicesAsync(int days, VendorKind kind, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(_options.ConnectionString)) return new(false, 0, []);
        try
        {
            await using var connection = new SqlConnection(_options.ConnectionString);
            await connection.OpenAsync(cancellationToken);
            const string filter = "VendorKind = @kind AND IsPaid = 1 AND IsCancelled = 0 AND CreatedAt >= DATEADD(day,-@days,SYSUTCDATETIME())";
            long bookings;
            await using (var command = Command(connection, $"SELECT COUNT(DISTINCT ReserveId) FROM tarantula.AnalyticsServiceBookings WHERE {filter}", days, kind))
                bookings = Convert.ToInt64(await command.ExecuteScalarAsync(cancellationToken));
            var services = new List<ServicePerformance>();
            await using (var command = Command(connection, $"""
                SELECT VendorId, MAX(VendorName), ServiceId, MAX(ServiceName), PackageId, MAX(PackageName), COUNT(DISTINCT ReserveId)
                FROM tarantula.AnalyticsServiceBookings WHERE {filter}
                GROUP BY VendorId, ServiceId, PackageId
                ORDER BY COUNT(DISTINCT ReserveId) DESC, ServiceId, PackageId, VendorId
                """, days, kind))
            {
                await using var rows = await command.ExecuteReaderAsync(cancellationToken);
                while (await rows.ReadAsync(cancellationToken))
                    services.Add(new(rows.GetInt64(0), rows.GetString(1), rows.GetInt64(2), rows.GetString(3),
                        rows.GetInt64(4), rows.GetString(5), Convert.ToInt64(rows.GetValue(6))));
            }
            return new(true, bookings, services);
        }
        catch (SqlException error) when (!cancellationToken.IsCancellationRequested)
        {
            logger.LogWarning(error, "The read-only service analytics view is unavailable for {Kind}.", kind);
            return new(false, 0, []);
        }
    }

    private SqlCommand Command(SqlConnection connection, string sql, int? days = null, VendorKind? kind = null)
    {
        var command = connection.CreateCommand();
        command.CommandText = sql;
        command.CommandTimeout = _options.CommandTimeoutSeconds;
        if (days.HasValue) command.Parameters.Add(new SqlParameter("@days", System.Data.SqlDbType.Int) { Value = days.Value });
        if (kind.HasValue) command.Parameters.Add(new SqlParameter("@kind", System.Data.SqlDbType.Int) { Value = (int)kind.Value });
        return command;
    }
}
