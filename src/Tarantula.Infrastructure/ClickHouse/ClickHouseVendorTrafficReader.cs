using System.Data.Common;
using ClickHouse.Client.ADO;
using Microsoft.Extensions.Options;
using Tarantula.Application.Abstractions;

namespace Tarantula.Infrastructure.ClickHouse;

internal sealed class ClickHouseVendorTrafficReader(IHttpClientFactory http, IOptions<ClickHouseOptions> options) : IVendorTrafficReader
{
    public async Task<VendorTrafficData> GetAsync(string projectId, int days, string reference, string pagePattern, CancellationToken cancellationToken)
    {
        using var connection = new ClickHouseConnection(options.Value.ConnectionString, http.CreateClient(ClickHouseEventStore.HttpClientName));
        await connection.OpenAsync(cancellationToken);
        var source = $$"""
            SELECT name, anonymous_id, session_id, received_at, properties,
                   name = '$pageview' AND match(path(ifNull(url, '')), {page:String}) AS is_page,
                   name = '$vendor_referral' AND JSONExtractString(properties, 'vendor_ref') = {ref:String}
                     AND match(path(ifNull(url, '')), {page:String}) AS is_referral
            FROM {{ClickHouseSchema.EventsTable(options.Value)}}
            WHERE project_id = {pid:String} AND received_at >= now64(3) - toIntervalDay({days:UInt32}) AND received_at <= now64(3)
              AND name IN ('$pageview', '$vendor_referral')
            """;
        long views, visitors, sessions, entries, referralVisitors, referralSessions;
        using (var command = Command(connection, $"""
            SELECT countIf(is_page), uniqExactIf(anonymous_id, is_page), uniqExactIf(tuple(anonymous_id, session_id), is_page),
                   countIf(is_referral), uniqExactIf(anonymous_id, is_referral), uniqExactIf(tuple(anonymous_id, session_id), is_referral)
            FROM ({source})
            """, projectId, days, reference, pagePattern))
        using (var rows = await command.ExecuteReaderAsync(cancellationToken))
        {
            await rows.ReadAsync(cancellationToken);
            views = Number(rows, 0); visitors = Number(rows, 1); sessions = Number(rows, 2);
            entries = Number(rows, 3); referralVisitors = Number(rows, 4); referralSessions = Number(rows, 5);
        }
        var daily = new List<VendorTrafficDay>();
        using (var command = Command(connection, $"""
            SELECT formatDateTime(received_at, '%Y-%m-%d', 'Asia/Tehran'), count(), uniqExact(anonymous_id), uniqExact(tuple(anonymous_id,session_id))
            FROM ({source}) WHERE is_page GROUP BY 1 ORDER BY 1
            """, projectId, days, reference, pagePattern))
        using (var rows = await command.ExecuteReaderAsync(cancellationToken))
            while (await rows.ReadAsync(cancellationToken)) daily.Add(new(rows.GetString(0), Number(rows, 1), Number(rows, 2), Number(rows, 3)));
        var links = new List<VendorReferralLink>();
        using (var command = Command(connection, $"""
            SELECT JSONExtractString(properties, 'link_id'), count(), uniqExact(anonymous_id), uniqExact(tuple(anonymous_id,session_id))
            FROM ({source}) WHERE is_referral GROUP BY 1 ORDER BY count() DESC, 1 LIMIT 501
            """, projectId, days, reference, pagePattern))
        using (var rows = await command.ExecuteReaderAsync(cancellationToken))
            while (await rows.ReadAsync(cancellationToken)) links.Add(new(rows.GetString(0), Number(rows, 1), Number(rows, 2), Number(rows, 3)));
        return new(views, visitors, sessions, entries, referralVisitors, referralSessions, daily, links.Take(500).ToArray(), links.Count > 500);
    }
    private static long Number(DbDataReader reader, int index) => Convert.ToInt64(reader.GetValue(index));
    private static DbCommand Command(ClickHouseConnection connection, string sql, string project, int days, string reference, string pattern)
    {
        var command = connection.CreateCommand(); command.CommandText = sql + " SETTINGS max_execution_time=20, max_memory_usage=134217728, max_threads=1";
        foreach (var (key, value) in new (string, object)[] { ("pid", project), ("days", (uint)days), ("ref", reference), ("page", pattern) })
        { var parameter = command.CreateParameter(); parameter.ParameterName = key; parameter.Value = value; command.Parameters.Add(parameter); }
        return command;
    }
}
