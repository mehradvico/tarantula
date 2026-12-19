using System.Data;
using System.Data.Common;
using System.Globalization;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Tarantula.Application.Abstractions;
using Tarantula.Application.Business;
using Tarantula.Application.Common;
using Tarantula.Infrastructure.Marketing;
using Tarantula.Infrastructure.Projects;

namespace Tarantula.Infrastructure.Pastil;

/// <summary>Reads only the four approved history views using the existing read-only connection.</summary>
public sealed class PastilBusinessHistoryReader(IOptions<PastilOptions> pastil, IOptions<ProjectsOptions> projects,
    ILogger<PastilBusinessHistoryReader> logger) : IBusinessHistoryReader
{
    // Both the keyset predicate and ORDER BY must use this exact binary collation.
    public static string SqlFor(string dataset)
    {
        var view = dataset switch
        {
            "users" => "HistoryUsers", "orders" => "HistoryOrders", "bookings" => "HistoryBookings",
            "payments" => "HistoryPayments", _ => throw new ArgumentOutOfRangeException(nameof(dataset))
        };
        return $$"""
            SELECT COUNT_BIG(*),
                COALESCE(SUM(CONVERT(bigint,CASE WHEN IsPaid=1 THEN 1 ELSE 0 END)),0),
                COALESCE(SUM(CONVERT(bigint,CASE WHEN Evidence='applied' THEN 1 ELSE 0 END)),0),
                COALESCE(SUM(CONVERT(bigint,CASE WHEN Evidence='legacy_success' THEN 1 ELSE 0 END)),0),
                COALESCE(SUM(CONVERT(bigint,CASE WHEN Amount IS NULL THEN 1 ELSE 0 END)),0),
                MIN(CreatedAt),MAX(CreatedAt)
            FROM tarantula.{{view}}
            WHERE (@from IS NULL OR CreatedAt>=@from) AND (@to IS NULL OR CreatedAt<@to)
                AND (@user IS NULL OR UserId=@user)
            OPTION (RECOMPILE, MAXDOP 1, MAX_GRANT_PERCENT=5);
            SELECT TOP (@limit) RecordId,UserId,CreatedAt,PaidAt,Kind,VendorId,TargetId,Status,IsPaid,Amount,Evidence
            FROM tarantula.{{view}}
            WHERE (@from IS NULL OR CreatedAt>=@from) AND (@to IS NULL OR CreatedAt<@to)
                AND (@user IS NULL OR UserId=@user)
                AND (@after IS NULL OR RecordId COLLATE Latin1_General_100_BIN2 > @after COLLATE Latin1_General_100_BIN2)
            ORDER BY RecordId COLLATE Latin1_General_100_BIN2
            OPTION (RECOMPILE, MAXDOP 1, MAX_GRANT_PERCENT=5);
            """;
    }

    public async Task<Result<BusinessHistoryData>> GetAsync(string projectId, BusinessHistoryFilter filter, CancellationToken ct)
    {
        if (projectId != "pastil") return Fail("project_not_connected");
        if (filter.Dataset is not ("users" or "orders" or "bookings" or "payments")
            || filter.Take is < 1 or > 250 || filter.After?.Length > 160)
            return Fail("invalid_history_query");
        if (string.IsNullOrWhiteSpace(pastil.Value.ConnectionString)) return Fail("business_not_connected");
        var secret = projects.Value.Items.FirstOrDefault(p => p.Id == projectId)?.ReadKey;
        if (string.IsNullOrWhiteSpace(secret)) return Fail("identity_key_unavailable");
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(ct);
        deadline.CancelAfter(TimeSpan.FromSeconds(45));
        try
        {
            var settings = new SqlConnectionStringBuilder(pastil.Value.ConnectionString)
            {
                ConnectTimeout = 15, ApplicationIntent = ApplicationIntent.ReadOnly
            };
            await using var connection = new SqlConnection(settings.ConnectionString);
            await connection.OpenAsync(deadline.Token);
            await using var command = connection.CreateCommand();
            command.CommandTimeout = Math.Clamp(pastil.Value.CommandTimeoutSeconds, 1, 30);
            command.CommandText = SqlFor(filter.Dataset);
            command.Parameters.Add(new SqlParameter("@from", SqlDbType.DateTime2) { Value = (object?)filter.FromUtc?.UtcDateTime ?? DBNull.Value });
            command.Parameters.Add(new SqlParameter("@to", SqlDbType.DateTime2) { Value = (object?)filter.ToUtcExclusive?.UtcDateTime ?? DBNull.Value });
            command.Parameters.Add(new SqlParameter("@user", SqlDbType.BigInt) { Value = (object?)filter.UserId ?? DBNull.Value });
            command.Parameters.Add(new SqlParameter("@after", SqlDbType.VarChar, 160) { Value = (object?)filter.After ?? DBNull.Value });
            command.Parameters.Add(new SqlParameter("@limit", SqlDbType.Int) { Value = filter.Take + 1 });
            await using var records = await command.ExecuteReaderAsync(deadline.Token);
            if (!await records.ReadAsync(deadline.Token)) return Fail("history_unavailable");
            var total = records.GetInt64(0);
            var paid = records.GetInt64(1);
            var applied = records.GetInt64(2);
            var legacy = records.GetInt64(3);
            var unknown = records.GetInt64(4);
            var oldest = Utc(records, 5);
            var newest = Utc(records, 6);
            if (!await records.NextResultAsync(deadline.Token)) return Fail("history_unavailable");
            var rows = new List<BusinessHistoryRow>(filter.Take);
            var hasMore = false;
            while (await records.ReadAsync(deadline.Token))
            {
                if (rows.Count == filter.Take) { hasMore = true; break; }
                rows.Add(new(Text(records, 0)!, MarketingIdentity.Hash(secret, projectId, "user", Text(records, 1)),
                    Utc(records, 2), Utc(records, 3), Text(records, 4), Text(records, 5), Text(records, 6),
                    Text(records, 7)!, records.IsDBNull(8) ? null : records.GetBoolean(8),
                    records.IsDBNull(9) ? null : records.GetDecimal(9), Text(records, 10)!));
            }
            return Result<BusinessHistoryData>.Success(new(total, paid, applied, legacy, unknown, oldest, newest,
                rows, hasMore ? rows[^1].Id : null));
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested) { throw; }
        catch (Exception ex)
        {
            var code = ex is OperationCanceledException || ex is SqlException { Number: -2 } ? "history_timeout"
                : ex is SqlException { Number: 208 or 229 } ? "history_view_unavailable" : "history_unavailable";
            // No SQL text, exception messages, connection strings or raw identities enter logs/responses.
            logger.LogWarning("Business history unavailable ({FailureCode}).", code);
            return Fail(code);
        }
    }

    private static Result<BusinessHistoryData> Fail(string code) =>
        Result<BusinessHistoryData>.Failure(ErrorKind.Unavailable, code, "Business history is unavailable.");
    private static string? Text(DbDataReader reader, int index) => reader.IsDBNull(index)
        ? null : Convert.ToString(reader.GetValue(index), CultureInfo.InvariantCulture);
    private static DateTimeOffset? Utc(DbDataReader reader, int index) => reader.IsDBNull(index)
        ? null : new DateTimeOffset(DateTime.SpecifyKind(reader.GetDateTime(index), DateTimeKind.Utc));
}
