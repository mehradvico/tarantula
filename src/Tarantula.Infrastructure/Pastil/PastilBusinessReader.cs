using System.Data.Common;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Options;
using Tarantula.Application.Abstractions;

namespace Tarantula.Infrastructure.Pastil;

public sealed class PastilOptions
{
    public string ProjectId { get; init; } = "demo";
    public const string SectionName = "Pastil";

    /// <summary>
    /// Connection string of the read-only <c>tarantula_reader</c> login (see docs/pastil/pastil-readonly.sql).
    /// It is a secret: keep it in user secrets or an environment variable, never in a file under Git.
    /// Empty means "not connected".
    /// </summary>
    public string? ConnectionString { get; set; }

    public int CommandTimeoutSeconds { get; set; } = 20;

    /// <summary>Off until the owner certifies lifetime supported-payment/legacy/wallet history coverage. No automatic enablement.</summary>
    public bool MarketingHistoryCoverageVerified { get; set; }

}

/// <summary>
/// Reads the approved reporting views in the <c>tarantula</c> schema with a SELECT-only login.
/// Verbatim “Other” answers are served separately from the cached aggregate report.
/// </summary>
public sealed class PastilBusinessReader(IOptions<PastilOptions> options, TimeProvider clock) : IBusinessReader, IRegistrationOtherResponseReader
{
    private const string PaidReserve = "IsCancel = 0 AND (PaidAt IS NOT NULL OR (VendorKind = 5 AND IsReserved = 1))";

    private static readonly string[] SourceNames = ["Unspecified", "Clinic", "PetShop", "Acquaintances", "SocialMedia", "Other", "Groomer", "Coach", "Google"];

    private readonly PastilOptions _options = options.Value;

    public string ProjectId => _options.ProjectId;
    public bool IsConnected => !string.IsNullOrWhiteSpace(_options.ConnectionString);

    public async Task CheckConnectionAsync(CancellationToken cancellationToken)
    {
        await using var connection = await OpenAsync(cancellationToken);
        await using var command = Command(connection, """
            SELECT TOP (0) v.VendorId, u.UserId, o.OrderId, r.ReserveId, c.CityId, p.ProviderId, s.OrderStoreId, cart.CartId
            FROM tarantula.Vendors v CROSS JOIN tarantula.Users u CROSS JOIN tarantula.ShopOrders o
            CROSS JOIN tarantula.Reserves r CROSS JOIN tarantula.Cities c CROSS JOIN tarantula.Providers p
            CROSS JOIN tarantula.ShopOrderStores s CROSS JOIN tarantula.Carts cart
            """);
        await using var rows = await command.ExecuteReaderAsync(cancellationToken);
    }

    public async Task<BusinessSqlResult> RunSqlPresetAsync(BusinessSqlPreset preset, int days, CancellationToken cancellationToken)
    {
        var sql = preset switch
        {
            BusinessSqlPreset.VendorsByCity => """
                SELECT TOP (100) COALESCE(c.Name, N'نامشخص') AS city, COUNT_BIG(*) AS vendors,
                    SUM(CAST(CASE WHEN v.Active = 1 AND v.ShowToSite = 1 THEN 1 ELSE 0 END AS bigint)) AS visible
                FROM tarantula.Vendors AS v
                LEFT JOIN tarantula.Cities AS c ON c.CityId = v.CityId
                WHERE v.Deleted = 0
                GROUP BY c.Name
                ORDER BY vendors DESC, city
                """,
            BusinessSqlPreset.PaidOrdersByDay => """
                SELECT CONVERT(char(10), CAST(CreatedAt AS date), 23) AS day, COUNT_BIG(*) AS orders,
                    COALESCE(SUM(CAST(Price AS bigint)), 0) AS gross
                FROM tarantula.ShopOrders
                WHERE IsPaid = 1 AND Deleted = 0 AND CancelledDate IS NULL
                    AND CreatedAt >= DATEADD(day, -@days, CAST(SYSUTCDATETIME() AS date))
                    AND CreatedAt < CAST(SYSUTCDATETIME() AS date)
                GROUP BY CAST(CreatedAt AS date)
                ORDER BY day
                """,
            _ => throw new ArgumentOutOfRangeException(nameof(preset))
        };
        await using var connection = await OpenAsync(cancellationToken);
        await using var command = Command(connection, sql);
        if (preset == BusinessSqlPreset.PaidOrdersByDay)
            command.Parameters.Add(new SqlParameter("@days", System.Data.SqlDbType.Int) { Value = days });

        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        var columns = Enumerable.Range(0, reader.FieldCount).Select(reader.GetName).ToArray();
        var rows = new List<object?[]>();
        while (await reader.ReadAsync(cancellationToken))
        {
            rows.Add([reader.GetString(0), reader.GetInt64(1), reader.GetInt64(2)]);
        }
        return new BusinessSqlResult(sql, columns, rows);
    }

    public async Task<BusinessOverview> GetOverviewAsync(CancellationToken cancellationToken)
    {
        await using var connection = await OpenAsync(cancellationToken);

        var users = await RowAsync(connection, """
            SELECT COUNT(*),
                   SUM(CASE WHEN CreatedAt >= DATEADD(day, -7,  SYSUTCDATETIME()) THEN 1 ELSE 0 END),
                   SUM(CASE WHEN CreatedAt >= DATEADD(day, -30, SYSUTCDATETIME()) THEN 1 ELSE 0 END)
            FROM tarantula.Users WHERE Deleted = 0
            """, r => (Total: r.GetInt32(0), Week: r.GetInt32(1), Month: r.GetInt32(2)), cancellationToken);

        var providers = await ScalarAsync(connection, "SELECT COUNT(*) FROM tarantula.Providers WHERE Deleted = 0", cancellationToken);

        var buyers = await ScalarAsync(connection, $"""
            SELECT COUNT(DISTINCT UserId) FROM (
                SELECT UserId FROM tarantula.ShopOrders
                 WHERE IsPaid = 1 AND Deleted = 0 AND CreatedAt >= DATEADD(day, -30, SYSUTCDATETIME())
                UNION ALL
                SELECT UserId FROM tarantula.Reserves
                 WHERE {PaidReserve} AND CreatedAt >= DATEADD(day, -30, SYSUTCDATETIME())) AS t
            """, cancellationToken);

        var vendors = await ListAsync(connection, """
            SELECT VendorKind, COUNT(*), SUM(CASE WHEN Active = 1 AND ShowToSite = 1 THEN 1 ELSE 0 END)
            FROM tarantula.Vendors WHERE Deleted = 0 GROUP BY VendorKind ORDER BY VendorKind
            """, r => new VendorKindCount((VendorKind)Convert.ToInt32(r.GetValue(0), System.Globalization.CultureInfo.InvariantCulture), r.GetInt32(1), r.GetInt32(2)), cancellationToken);

        var shop = await RowAsync(connection, """
            SELECT COUNT(*), COALESCE(CAST(SUM(Price) AS bigint), 0), COALESCE(CAST(SUM(SiteShare) AS bigint), 0)
            FROM tarantula.ShopOrders
            WHERE IsPaid = 1 AND Deleted = 0 AND CreatedAt >= DATEADD(day, -30, SYSUTCDATETIME())
            """, r => new SalesSummary(r.GetInt32(0), r.GetInt64(1), r.GetInt64(2)), cancellationToken);

        var reserves = await RowAsync(connection, $"""
            SELECT COUNT(*), COALESCE(CAST(SUM(Price) AS bigint), 0), COALESCE(CAST(SUM(SiteShare) AS bigint), 0)
            FROM tarantula.Reserves
            WHERE {PaidReserve} AND CreatedAt >= DATEADD(day, -30, SYSUTCDATETIME())
            """, r => new SalesSummary(r.GetInt32(0), r.GetInt64(1), r.GetInt64(2)), cancellationToken);

        // A cart counts as abandoned when it still has items, was touched in the last 7 days but not in the last hour,
        // and its owner has not ordered anything since.
        var carts = await RowAsync(connection, """
            SELECT COUNT(*), COALESCE(CAST(SUM(c.Price) AS bigint), 0)
            FROM tarantula.Carts AS c
            WHERE c.UserId IS NOT NULL AND c.ItemCount > 0
              AND c.UpdatedAt >= DATEADD(day, -7, SYSUTCDATETIME())
              AND c.UpdatedAt <  DATEADD(hour, -1, SYSUTCDATETIME())
              AND NOT EXISTS (SELECT 1 FROM tarantula.ShopOrders AS o WHERE o.UserId = c.UserId AND o.CreatedAt >= c.UpdatedAt)
            """, r => new AbandonedCarts(r.GetInt32(0), r.GetInt64(1)), cancellationToken);

        return new BusinessOverview(users.Total, users.Week, users.Month, providers, buyers, vendors, shop, reserves, carts);
    }

    public async Task<SalesReport> GetSalesAsync(CancellationToken cancellationToken)
    {
        await using var connection = await OpenAsync(cancellationToken);
        var until = DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime);
        var start = until.AddDays(-180);
        await using var command = Command(connection, $"""
            SELECT d, SUM(orders), SUM(sales), SUM(reservations), SUM(reservation_sales)
            FROM (
                SELECT CAST(CreatedAt AS date) AS d, COUNT(*) AS orders,
                       COALESCE(SUM(CAST(Price AS bigint)), 0) AS sales,
                       0 AS reservations, CAST(0 AS bigint) AS reservation_sales
                FROM tarantula.ShopOrders
                WHERE IsPaid = 1 AND Deleted = 0 AND CancelledDate IS NULL AND CreatedAt >= @start AND CreatedAt < @until
                GROUP BY CAST(CreatedAt AS date)
                UNION ALL
                SELECT CAST(CreatedAt AS date), 0, CAST(0 AS bigint), COUNT(*), COALESCE(SUM(CAST(Price AS bigint)), 0)
                FROM tarantula.Reserves
                WHERE {PaidReserve} AND CreatedAt >= @start AND CreatedAt < @until
                GROUP BY CAST(CreatedAt AS date)
            ) AS sales_by_type
            GROUP BY d
            ORDER BY d
            """);
        command.Parameters.Add(new SqlParameter("@start", System.Data.SqlDbType.Date) { Value = start.ToDateTime(TimeOnly.MinValue) });
        command.Parameters.Add(new SqlParameter("@until", System.Data.SqlDbType.Date) { Value = until.ToDateTime(TimeOnly.MinValue) });

        var found = new Dictionary<DateOnly, SalesDay>();
        await using (var rows = await command.ExecuteReaderAsync(cancellationToken))
        {
            while (await rows.ReadAsync(cancellationToken))
            {
                var day = DateOnly.FromDateTime(rows.GetDateTime(0));
                found.Add(day, new SalesDay(day, rows.GetInt32(1), rows.GetInt64(2), rows.GetInt32(3), rows.GetInt64(4)));
            }
        }

        var rating = await RowAsync(connection, """
            SELECT SUM(CAST(RateAvg AS float) * RateCount) / NULLIF(SUM(CAST(RateCount AS bigint)), 0),
                   COALESCE(SUM(CAST(RateCount AS bigint)), 0)
            FROM tarantula.Vendors
            WHERE Deleted = 0 AND RateCount > 0 AND RateAvg IS NOT NULL
            """, r => (Average: r.IsDBNull(0) ? (double?)null : r.GetDouble(0), Count: r.GetInt64(1)), cancellationToken);

        var days = Enumerable.Range(0, 180).Select(start.AddDays)
            .Select(day => found.GetValueOrDefault(day) ?? new SalesDay(day, 0, 0, 0, 0)).ToArray();
        return new SalesReport(until, days, rating.Average, rating.Count);
    }

    public async Task<UsersReport> GetUsersReportAsync(CancellationToken cancellationToken)
    {
        await using var connection = await OpenAsync(cancellationToken);

        var total = await ScalarAsync(connection, "SELECT COUNT(*) FROM tarantula.Users WHERE Deleted = 0", cancellationToken);

        var signups = await ListAsync(connection, """
            SELECT CAST(CreatedAt AS date), COUNT(*) FROM tarantula.Users
            WHERE Deleted = 0 AND CreatedAt >= DATEADD(day, -30, SYSUTCDATETIME())
            GROUP BY CAST(CreatedAt AS date) ORDER BY 1
            """, r => new DailyCount(DateOnly.FromDateTime(r.GetDateTime(0)), r.GetInt32(1)), cancellationToken);

        var sources = await ListAsync(connection, """
            SELECT RegistrationSource, COUNT(*) FROM tarantula.Users WHERE Deleted = 0 GROUP BY RegistrationSource ORDER BY 2 DESC
            """, r =>
        {
            var id = r.GetInt32(0);
            return new SourceCount(id, id >= 0 && id < SourceNames.Length ? SourceNames[id] : "Unknown", r.GetInt32(1));
        }, cancellationToken);

        // Every purchase of one User, whatever it was: a shop order or a paid reserve.
        var purchases = $"""
            SELECT UserId, COUNT(*) AS n, SUM(amount) AS spent FROM (
                SELECT UserId, Price AS amount FROM tarantula.ShopOrders WHERE IsPaid = 1 AND Deleted = 0
                UNION ALL
                SELECT UserId, Price FROM tarantula.Reserves WHERE {PaidReserve}) AS t
            GROUP BY UserId
            """;

        var buyers = await RowAsync(connection,
            $"SELECT COUNT(*), COALESCE(SUM(CASE WHEN n >= 2 THEN 1 ELSE 0 END), 0) FROM ({purchases}) AS b",
            r => (All: r.GetInt32(0), Repeat: r.GetInt32(1)), cancellationToken);

        var top = await ListAsync(connection,
            $"""
            SELECT TOP 20 b.UserId, COALESCE(u.DisplayName, N''), b.n, CAST(b.spent AS bigint)
            FROM ({purchases}) AS b LEFT JOIN tarantula.Users AS u ON u.UserId = b.UserId
            ORDER BY b.spent DESC
            """,
            r => new TopSpender(r.GetInt64(0), r.GetString(1), r.GetInt32(2), r.GetInt64(3)), cancellationToken);

        return new UsersReport(total, buyers.All, buyers.Repeat, signups, sources, top);
    }

    public async Task<IReadOnlyList<VendorFacts>> GetVendorsAsync(CancellationToken cancellationToken)
    {
        await using var connection = await OpenAsync(cancellationToken);

        // Stores sell through shop orders, the other kinds through reserves. Schools have no sales data (see VendorSignal).
        return await ListAsync(connection, $"""
            WITH shop AS (
                SELECT os.StoreId AS VendorId, COUNT(*) AS n, SUM(os.Price) AS amount
                FROM tarantula.ShopOrderStores AS os
                JOIN tarantula.ShopOrders AS o ON o.OrderId = os.OrderId
                WHERE o.IsPaid = 1 AND o.Deleted = 0 AND os.Deleted = 0
                  AND o.CreatedAt >= DATEADD(day, -30, SYSUTCDATETIME())
                GROUP BY os.StoreId),
            booked AS (
                SELECT VendorKind, VendorId, COUNT(*) AS n, SUM(Price) AS amount
                FROM tarantula.Reserves
                WHERE {PaidReserve} AND CreatedAt >= DATEADD(day, -30, SYSUTCDATETIME())
                GROUP BY VendorKind, VendorId)
            SELECT v.VendorKind, v.VendorId, v.Name, c.Name, v.Active, v.Approved, v.ShowToSite,
                   v.RateAvg, v.RateCount, v.CreatedAt,
                   COALESCE(CASE WHEN v.VendorKind = 1 THEN s.n ELSE b.n END, 0),
                   COALESCE(CAST(CASE WHEN v.VendorKind = 1 THEN s.amount ELSE b.amount END AS bigint), 0)
            FROM tarantula.Vendors AS v
            LEFT JOIN tarantula.Cities AS c ON c.CityId = v.CityId
            LEFT JOIN shop   AS s ON v.VendorKind = 1 AND s.VendorId = v.VendorId
            LEFT JOIN booked AS b ON b.VendorKind = v.VendorKind AND b.VendorId = v.VendorId
            WHERE v.Deleted = 0
            """, r => new VendorFacts(
                (VendorKind)Convert.ToInt32(r.GetValue(0), System.Globalization.CultureInfo.InvariantCulture),
                r.GetInt64(1),
                r.IsDBNull(2) ? string.Empty : r.GetString(2),
                r.IsDBNull(3) ? null : r.GetString(3),
                r.GetBoolean(4),
                r.IsDBNull(5) ? null : r.GetBoolean(5),
                r.GetBoolean(6),
                r.GetDouble(7),
                r.GetInt32(8),
                r.IsDBNull(9) ? null : new DateTimeOffset(DateTime.SpecifyKind(r.GetDateTime(9), DateTimeKind.Utc)),
                r.GetInt32(10),
                r.GetInt64(11)), cancellationToken);
    }

    public async Task<RegistrationOtherResponsePage> ReadOtherResponsesAsync(long? before, CancellationToken cancellationToken)
    {
        const int pageSize = 25;
        await using var connection = await OpenAsync(cancellationToken);
        await using var command = Command(connection, """
            SELECT TOP (@take) ResponseId, ResponseText FROM tarantula.RegistrationOtherResponses
            WHERE @before IS NULL OR ResponseId < @before
            ORDER BY ResponseId DESC
            """);
        command.Parameters.Add(new SqlParameter("@before", System.Data.SqlDbType.BigInt) { Value = (object?)before ?? DBNull.Value });
        command.Parameters.Add(new SqlParameter("@take", System.Data.SqlDbType.Int) { Value = pageSize + 1 });
        await using var rows = await command.ExecuteReaderAsync(cancellationToken);
        var answers = new List<string>(pageSize);
        long lastId = 0;
        while (await rows.ReadAsync(cancellationToken))
        {
            if (answers.Count == pageSize)
                return new(answers, lastId.ToString(System.Globalization.CultureInfo.InvariantCulture));

            lastId = rows.GetInt64(0);
            answers.Add(rows.GetString(1));
        }

        return new(answers, null);
    }

    private async Task<SqlConnection> OpenAsync(CancellationToken cancellationToken)
    {
        var connection = new SqlConnection(_options.ConnectionString);
        try
        {
            await connection.OpenAsync(cancellationToken);
            return connection;
        }
        catch
        {
            await connection.DisposeAsync();
            throw;
        }
    }

    private DbCommand Command(SqlConnection connection, string sql)
    {
        var command = connection.CreateCommand();
        command.CommandText = sql;
        command.CommandTimeout = _options.CommandTimeoutSeconds;
        return command;
    }

    private async Task<int> ScalarAsync(SqlConnection connection, string sql, CancellationToken cancellationToken)
    {
        await using var command = Command(connection, sql);
        return Convert.ToInt32(await command.ExecuteScalarAsync(cancellationToken) ?? 0, System.Globalization.CultureInfo.InvariantCulture);
    }

    private async Task<T> RowAsync<T>(SqlConnection connection, string sql, Func<DbDataReader, T> map, CancellationToken cancellationToken)
    {
        var rows = await ListAsync(connection, sql, map, cancellationToken);
        return rows[0];
    }

    private async Task<List<T>> ListAsync<T>(SqlConnection connection, string sql, Func<DbDataReader, T> map, CancellationToken cancellationToken)
    {
        await using var command = Command(connection, sql);
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        var rows = new List<T>();
        while (await reader.ReadAsync(cancellationToken))
        {
            rows.Add(map(reader));
        }

        return rows;
    }
}
