using System.Data.Common;
using System.Globalization;
using ClickHouse.Client.ADO;
using Microsoft.Extensions.Options;
using Tarantula.Application.Abstractions;

namespace Tarantula.Infrastructure.ClickHouse;

internal sealed class ClickHouseBehaviorReportsReader(IHttpClientFactory http, IOptions<ClickHouseOptions> options) : IBehaviorReportsReader
{
    // Fail explicitly on expensive queries instead of silently sampling or returning misleading zeros.
    private const string Limits = " SETTINGS max_execution_time=20, max_memory_usage=134217728, max_threads=1";
    private string Table => ClickHouseSchema.EventsTable(options.Value);
    private const string Window = "project_id = {pid:String} AND received_at >= now64(3) - toIntervalDay({days:UInt32}) AND received_at <= now64(3)";
    private ClickHouseConnection Connection() => new(options.Value.ConnectionString, http.CreateClient(ClickHouseEventStore.HttpClientName));

    public async Task<FunnelData> FunnelAsync(string project, int days, IReadOnlyList<string> events, int windowMinutes, CancellationToken ct)
    {
        using var connection = Connection(); await connection.OpenAsync(ct);
        var conditions = string.Join(", ", events.Select((_, i) => $"name = {{e{i}:String}}"));
        var names = string.Join(", ", events.Select((_, i) => $"{{e{i}:String}}"));
        var columns = string.Join(", ", events.Select((_, i) => $"countIf(level >= {i + 1})"));
        // Millisecond timestamps preserve ordering. Equal timestamps cannot establish strict order.
        var window = ((long)windowMinutes * 60000).ToString(CultureInfo.InvariantCulture);
        using var command = Command(connection, $"""
            SELECT {columns} FROM (
              SELECT windowFunnel({window}, 'strict_increase')
                (toUInt64(toUnixTimestamp64Milli(occurred_at)), {conditions}) AS level
              FROM {Table} WHERE {Window} AND name IN ({names})
              GROUP BY anonymous_id, session_id
            )
            """, project, days, events);
        using var rows = await command.ExecuteReaderAsync(ct); await rows.ReadAsync(ct);
        var counts = events.Select((_, i) => Number(rows, i)).ToArray();
        var steps = events.Select((name, i) => new FunnelStep(name, counts[i], i == 0 ? 0 : counts[i - 1] - counts[i],
            counts[0] == 0 ? 0 : (double)counts[i] / counts[0])).ToArray();
        return new(windowMinutes, counts[0], counts[^1], steps);
    }

    public async Task<PathData> PathsAsync(string project, int days, CancellationToken ct)
    {
        using var connection = Connection(); await connection.OpenAsync(ct);
        var source = $"""
            SELECT anonymous_id, session_id,
              arrayCompact(arrayMap(item -> item.4,
                arraySort(groupArray((occurred_at, received_at, id, path(ifNull(url, ''))))))) AS pages
            FROM {Table} WHERE {Window} AND name = '$pageview' AND startsWith(path(ifNull(url, '')), '/')
            GROUP BY anonymous_id, session_id
            """;
        long sessions;
        using (var command = Command(connection, $"SELECT count() FROM ({source})", project, days))
        using (var rows = await command.ExecuteReaderAsync(ct))
        { await rows.ReadAsync(ct); sessions = Number(rows, 0); }
        var transitions = new List<PageTransition>();
        using (var command = Command(connection, $"""
            SELECT edge.1, edge.2, count(), uniqExact(tuple(anonymous_id, session_id))
            FROM ({source}) ARRAY JOIN arrayZip(arrayPopBack(pages), arrayPopFront(pages)) AS edge
            GROUP BY edge ORDER BY 4 DESC, 3 DESC, edge LIMIT 50
            """, project, days))
        using (var rows = await command.ExecuteReaderAsync(ct))
            while (await rows.ReadAsync(ct)) transitions.Add(new(rows.GetString(0), rows.GetString(1), Number(rows, 2), Number(rows, 3)));
        var exits = new List<PageExit>();
        using (var command = Command(connection, $"""
            SELECT arrayElement(pages, -1) AS last_page, count()
            FROM ({source}) GROUP BY last_page ORDER BY 2 DESC, last_page LIMIT 30
            """, project, days))
        using (var rows = await command.ExecuteReaderAsync(ct))
            while (await rows.ReadAsync(ct)) exits.Add(new(rows.GetString(0), Number(rows, 1)));
        return new(sessions, transitions, exits);
    }

    public async Task<RetentionData> RetentionAsync(string project, int days, CancellationToken ct)
    {
        using var connection = Connection(); await connection.OpenAsync(ct);
        // First observed activity among retained data, not an account's signup or first-ever visit.
        // Only completed target days are eligible, so today's unfinished return count is not shown as a failure.
        using var command = Command(connection, $$"""
            SELECT toString(first_day), count(), offset,
              countIf(offset = 0 OR addDays(first_day, offset) < toDate(now(), 'Asia/Tehran')),
              countIf((offset = 0 OR addDays(first_day, offset) < toDate(now(), 'Asia/Tehran'))
                AND has(active_days, addDays(first_day, offset)))
            FROM (
              SELECT anonymous_id, min(toDate(received_at, 'Asia/Tehran')) AS first_day,
                groupUniqArray(toDate(received_at, 'Asia/Tehran')) AS active_days
              FROM {{Table}} WHERE project_id = {pid:String} AND received_at <= now64(3) AND name NOT IN ('$heartbeat','$page_engagement')
              GROUP BY anonymous_id
            ) ARRAY JOIN [0, 1, 3, 7, 14, 28] AS offset
            WHERE first_day >= toDate(now(), 'Asia/Tehran') - {days:UInt32} + 1
            GROUP BY first_day, offset ORDER BY first_day, offset
            """, project, days);
        using var rows = await command.ExecuteReaderAsync(ct);
        var cohorts = new Dictionary<string, (long Visitors, List<RetentionCell> Cells)>();
        while (await rows.ReadAsync(ct))
        {
            var day = rows.GetString(0); var visitors = Number(rows, 1); var eligible = Number(rows, 3); var returning = Number(rows, 4);
            if (!cohorts.TryGetValue(day, out var cohort)) cohorts[day] = cohort = (visitors, []);
            cohort.Cells.Add(new(Convert.ToInt32(rows.GetValue(2)), eligible, returning, eligible == 0 ? null : (double)returning / eligible));
        }
        return new([0, 1, 3, 7, 14, 28], cohorts.Select(pair => new RetentionCohort(pair.Key, pair.Value.Visitors, pair.Value.Cells)).ToArray());
    }

    public async Task<AudienceData> AudienceAsync(string project, int days, IReadOnlyList<string> events, string match, int minimum, CancellationToken ct)
    {
        using var connection = Connection(); await connection.OpenAsync(ct);
        var names = string.Join(", ", events.Select((_, i) => $"{{e{i}:String}}"));
        using var command = Command(connection, $$"""
            WITH source AS (SELECT anonymous_id, name FROM {{Table}} WHERE {{Window}} AND name NOT IN ('$heartbeat','$page_engagement'))
            SELECT
              (SELECT count() FROM (
                SELECT anonymous_id FROM (
                  SELECT anonymous_id, name FROM source WHERE name IN ({{names}})
                  GROUP BY anonymous_id, name HAVING count() >= {minimum:UInt32}
                ) GROUP BY anonymous_id HAVING count() >= {required:UInt32}
              )),
              (SELECT uniqExact(anonymous_id) FROM source)
            """, project, days, events);
        Add(command, "minimum", (uint)minimum); Add(command, "required", (uint)(match == "all" ? events.Count : 1));
        using var rows = await command.ExecuteReaderAsync(ct); await rows.ReadAsync(ct);
        return new(match, minimum, Number(rows, 0), Number(rows, 1));
    }

    private static long Number(DbDataReader rows, int i) => Convert.ToInt64(rows.GetValue(i));
    private static DbCommand Command(ClickHouseConnection connection, string sql, string project, int days, IReadOnlyList<string>? events = null)
    {
        var command = connection.CreateCommand(); command.CommandText = sql + Limits;
        Add(command, "pid", project); Add(command, "days", (uint)days);
        if (events is not null) for (var i = 0; i < events.Count; i++) Add(command, $"e{i}", events[i]);
        return command;
    }
    private static void Add(DbCommand command, string name, object value)
    {
        var parameter = command.CreateParameter(); parameter.ParameterName = name; parameter.Value = value; command.Parameters.Add(parameter);
    }
}
