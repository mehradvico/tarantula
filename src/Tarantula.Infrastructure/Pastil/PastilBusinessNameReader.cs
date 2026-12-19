using System.Data;
using System.Text.Json;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Tarantula.Application.Abstractions;

namespace Tarantula.Infrastructure.Pastil;

/// <summary>Bounded lookups against existing approved SELECT-only views. No raw tables or identity reversal.</summary>
public sealed class PastilBusinessNameReader(IOptions<PastilOptions> options,
    ILogger<PastilBusinessNameReader> logger) : IBusinessNameReader
{
    public async Task<BusinessNamesReport> ReadAsync(IReadOnlyList<BusinessNameReference> references, CancellationToken ct)
    {
        if (references.Count > 250 || references.Any(r => !BusinessNameRules.IsValid(r)))
            throw new ArgumentException("Invalid name references.", nameof(references));
        var result = references.Select(r => new BusinessNameEntry(r.Type, r.Id, r.Kind, r.VendorId, null, "unavailable")).ToArray();
        if (references.Count == 0 || string.IsNullOrWhiteSpace(options.Value.ConnectionString)) return new(result);
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(ct);
        deadline.CancelAfter(TimeSpan.FromSeconds(30));
        try
        {
            var settings = new SqlConnectionStringBuilder(options.Value.ConnectionString)
            { ConnectTimeout = 10, ApplicationIntent = ApplicationIntent.ReadOnly };
            await using var connection = new SqlConnection(settings.ConnectionString);
            await connection.OpenAsync(deadline.Token);
            // A missing optional catalog must not hide names from another available catalog.
            foreach (var group in references.Select((r, index) => new { Reference = r, Index = index })
                .GroupBy(r => r.Reference.Type switch { "user" => "user", "vendor" => "vendor", "product" or "product_item" => "product", _ => "service" }))
            {
                var subset = group.ToArray();
                try
                {
                    await using var command = connection.CreateCommand();
                    command.CommandTimeout = Math.Clamp(options.Value.CommandTimeoutSeconds, 1, 20);
                    command.CommandText = SqlFor(group.Key);
                    command.Parameters.Add(new SqlParameter("@references", SqlDbType.NVarChar, -1)
                    {
                        Value = JsonSerializer.Serialize(subset.Select(r => new
                        { r.Index, r.Reference.Type, r.Reference.Id, Kind = BusinessNameRules.KindNumber(r.Reference.Kind), r.Reference.VendorId }))
                    });
                    var names = new Dictionary<int, SortedSet<string>>();
                    await using var rows = await command.ExecuteReaderAsync(deadline.Token);
                    while (await rows.ReadAsync(deadline.Token))
                    {
                        var index = rows.GetInt32(0);
                        var name = rows.IsDBNull(1) ? null : rows.GetString(1).Trim();
                        if (string.IsNullOrWhiteSpace(name)) continue;
                        if (!names.TryGetValue(index, out var found)) names[index] = found = new(StringComparer.Ordinal);
                        found.Add(name);
                    }
                    foreach (var item in subset)
                    {
                        var name = names.TryGetValue(item.Index, out var found) ? string.Join(" / ", found) : null;
                        result[item.Index] = result[item.Index] with { Name = name, Status = name is null ? "missing" : "resolved" };
                    }
                }
                catch (SqlException) when (!deadline.IsCancellationRequested)
                {
                    // Do not log the SQL exception: it can contain schema, connection or identity details.
                    logger.LogWarning("Business name catalog unavailable ({Catalog}).", group.Key);
                }
            }
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested) { throw; }
        catch (Exception error) when (error is SqlException or OperationCanceledException)
        { logger.LogWarning("Business name lookup unavailable."); }
        return new(result);
    }

    private static string SqlFor(string source)
    {
        const string input = """
            WITH refs AS (
                SELECT * FROM OPENJSON(@references) WITH (
                    [Index] int, [Type] varchar(20), Id varchar(40), Kind int, VendorId bigint
                )
            )
            """;
        var query = source switch
        {
            "user" => """
                SELECT r.[Index], u.DisplayName FROM refs r
                JOIN tarantula.Users u ON u.UserId=TRY_CONVERT(bigint,r.Id) WHERE u.Deleted=0
                """,
            "vendor" => """
                SELECT r.[Index], v.Name FROM refs r
                JOIN tarantula.Vendors v ON v.VendorKind=r.Kind AND v.VendorId=TRY_CONVERT(bigint,r.Id)
                JOIN tarantula.AnalyticsEligibleVendors allowed ON allowed.VendorKind=v.VendorKind AND allowed.VendorId=v.VendorId
                WHERE v.Deleted=0 AND (r.VendorId IS NULL OR r.VendorId=v.VendorId)
                """,
            "product" => """
                SELECT DISTINCT r.[Index], p.ProductName FROM refs r
                JOIN tarantula.AnalyticsProductCatalog p ON
                    (r.[Type]='product' AND p.ProductId=TRY_CONVERT(bigint,r.Id)
                    OR r.[Type]='product_item' AND p.ProductItemId=TRY_CONVERT(bigint,r.Id))
                WHERE r.VendorId IS NULL OR p.VendorId=r.VendorId
                """,
            "service" => """
                SELECT DISTINCT r.[Index], CASE WHEN r.[Type]='package' THEN NULLIF(LTRIM(RTRIM(s.PackageName)),N'')
                    WHEN r.[Type]='booking' AND NULLIF(LTRIM(RTRIM(s.PackageName)),N'') IS NOT NULL
                        THEN CONCAT(NULLIF(realName.ServiceName,N''),CASE WHEN realName.ServiceName IS NOT NULL THEN N' — ' ELSE N'' END,s.PackageName)
                    ELSE realName.ServiceName END
                FROM refs r JOIN tarantula.AnalyticsServiceBookings s ON s.VendorKind=r.Kind AND
                    (r.[Type]='service' AND s.ServiceId=TRY_CONVERT(bigint,r.Id)
                    OR r.[Type]='package' AND s.PackageId=TRY_CONVERT(bigint,r.Id)
                    OR r.[Type]='booking' AND CONVERT(varchar(40),s.ReserveId)=r.Id)
                CROSS APPLY (SELECT CASE WHEN s.ServiceName IN
                    (N'خدمت کلینیک',N'خدمت آرایشگاه',N'خدمت مربی',N'دورهٔ مدرسه') THEN NULL
                    ELSE NULLIF(LTRIM(RTRIM(s.ServiceName)),N'') END AS ServiceName) realName
                WHERE (r.VendorId IS NULL OR s.VendorId=r.VendorId)
                """,
            _ => throw new ArgumentOutOfRangeException(nameof(source))
        };
        return input + "\n" + query + "\nOPTION (MAXDOP 1, MAX_GRANT_PERCENT=5);";
    }
}
