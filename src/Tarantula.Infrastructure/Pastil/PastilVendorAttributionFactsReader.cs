using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Tarantula.Application.Abstractions;

namespace Tarantula.Infrastructure.Pastil;

internal sealed class PastilVendorAttributionFactsReader(IOptions<PastilOptions> options, ILogger<PastilVendorAttributionFactsReader> logger) : IVendorAttributionFactsReader, IVendorEligibilityReader
{
    public async Task<VendorEligibility> GetEligibilityAsync(string kind, long vendorId, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(options.Value.ConnectionString)) return new(false, false);
        var code = kind switch { "store"=>1, "clinic"=>2, "groomer"=>3, "coach"=>4, "pansion"=>5, "school"=>6, _=>0 };
        if (code == 0) return new(true, false);
        try
        {
            await using var connection = new SqlConnection(options.Value.ConnectionString); await connection.OpenAsync(ct);
            await using var command = new SqlCommand("SELECT CASE WHEN EXISTS(SELECT 1 FROM tarantula.AnalyticsEligibleVendors WHERE VendorKind=@kind AND VendorId=@vendor) THEN 1 ELSE 0 END", connection) { CommandTimeout=15 };
            command.Parameters.AddWithValue("@kind",code); command.Parameters.AddWithValue("@vendor",vendorId);
            return new(true, Convert.ToInt32(await command.ExecuteScalarAsync(ct)) == 1);
        }
        catch(SqlException error) when(!ct.IsCancellationRequested)
        { logger.LogWarning(error,"Vendor eligibility is unavailable."); return new(false,false); }
    }
    public async Task<VendorAttributionFacts> GetAsync(int days, string kind, long vendorId, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(options.Value.ConnectionString)) return new(false, [], []);
        try
        {
            await using var connection = new SqlConnection(options.Value.ConnectionString); await connection.OpenAsync(ct);
            var products = new List<VendorProductOwner>();
            if (kind == "store")
            {
                await using var command = new SqlCommand("SELECT CAST(ProductId AS varchar(20)), CAST(ProductItemId AS varchar(20)), ProductName FROM tarantula.AnalyticsVendorProducts WHERE VendorId=@vendor", connection) { CommandTimeout = 15 };
                command.Parameters.AddWithValue("@vendor", vendorId);
                await using var rows = await command.ExecuteReaderAsync(ct);
                while (await rows.ReadAsync(ct)) products.Add(new(rows.GetString(0), rows.GetString(1), rows.GetString(2)));
            }
            var links = new List<VerifiedLinkPurchases>();
            await using (var command = new SqlCommand("""
                SELECT LinkId, COUNT(DISTINCT PurchaseId) FROM tarantula.AnalyticsLinkPurchases
                WHERE VendorKind=@kind AND VendorId=@vendor AND PaidAt >= DATEADD(day,-@days,SYSUTCDATETIME()) AND PaidAt <= SYSUTCDATETIME()
                GROUP BY LinkId
                """, connection) { CommandTimeout = 15 })
            {
                command.Parameters.AddWithValue("@vendor", vendorId); command.Parameters.AddWithValue("@days", days);
                command.Parameters.Add(new SqlParameter("@kind", System.Data.SqlDbType.VarChar, 12) { Value = kind });
                await using var rows = await command.ExecuteReaderAsync(ct);
                while (await rows.ReadAsync(ct)) links.Add(new(rows.GetGuid(0).ToString("D"), Convert.ToInt64(rows.GetValue(1))));
            }
            return new(true, products, links);
        }
        catch (SqlException error) when (!ct.IsCancellationRequested)
        { logger.LogWarning(error, "Vendor attribution read-only views are unavailable."); return new(false, [], []); }
    }
}
