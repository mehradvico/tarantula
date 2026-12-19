using System.Data.Common;
using System.Globalization;
using ClickHouse.Client.ADO;
using Microsoft.Extensions.Options;
using Tarantula.Application.Abstractions;

namespace Tarantula.Infrastructure.ClickHouse;

internal sealed class ClickHouseActivityReportReader(IHttpClientFactory clients, IOptions<ClickHouseOptions> options)
    : IActivityReportReader
{
    private const string Day = "toDate(occurred_at, 'Asia/Tehran')";
    // Keep filters and output on the same normalized routes as JourneyAnalysis.PagePath.
    private const string Page = """
        if(empty(ifNull(url, '')), '', concat('/', arrayStringConcat(arrayMap(segment ->
          if(length(segment) > 64 OR match(segment, '^([0-9]+|[0-9a-fA-F-]{16,})$|@|%40|[0-9]{7}'), ':id', segment),
          arrayFilter(segment -> notEmpty(segment), splitByChar('/', path(ifNull(url, ''))))), '/')))
        """;
    private const string Activity = "name NOT IN ('$heartbeat', '$page_engagement')";
    private const string End = "occurred_at < fromUnixTimestamp64Milli({end_ms:Int64})";
    private const string Start = "occurred_at >= toDateTime(concat({first_day:String}, ' 00:00:00'), 'Asia/Tehran')";

    private ClickHouseConnection CreateConnection() =>
        new(options.Value.ConnectionString, clients.CreateClient(ClickHouseEventStore.HttpClientName));

    public async Task<ActivityReport> ReadActivityAsync(string projectId, DateOnly firstDay, DateOnly today, DateTimeOffset until,
        string? page, string? goal, CancellationToken cancellationToken)
    {
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        deadline.CancelAfter(TimeSpan.FromSeconds(25));
        var ct = deadline.Token;
        using var connection = CreateConnection();
        await connection.OpenAsync(ct);
        var table = ClickHouseSchema.EventsTable(options.Value);
        var scope = $$"""project_id = {pid:String} AND {{Start}} AND {{End}} AND {{Activity}}""";
        const string goalMatch = "name = {goal:String}";
        var pageMatch = page is null ? "" : $$"""AND {{Page}} = {page:String}""";
        using var counts = Command(connection, $$"""
            SELECT GROUPING(activity_day) AS total, toString(activity_day),
                   uniqExactIf(anonymous_id, anonymous_id != ''),
                   uniqExactIf(tuple(anonymous_id, session_id), anonymous_id != '' AND session_id != ''),
                   countIf(name = '$pageview'), count(), countIf({{goalMatch}}),
                   uniqExactIf(tuple(anonymous_id, session_id), {{goalMatch}} AND anonymous_id != '' AND session_id != '')
            FROM (SELECT {{Day}} AS activity_day, anonymous_id, session_id, name FROM {{table}} WHERE {{scope}} {{pageMatch}})
            GROUP BY GROUPING SETS ((activity_day), ())
            """, projectId, firstDay, until, page, goal ?? "");
        var totals = new ActivityTotals(0, 0, 0, 0, 0, 0);
        var daily = new List<ActivityBucket>();
        using (var result = await counts.ExecuteReaderAsync(ct))
        {
            while (await result.ReadAsync(ct))
            {
                var row = new ActivityTotals(Long(result, 2), Long(result, 3), Long(result, 4), Long(result, 5), Long(result, 6), Long(result, 7));
                if (Long(result, 0) != 0) totals = row;
                else daily.Add(new ActivityBucket(ReadDay(result, 1), row));
            }
        }
        if (goal is not null) return new ActivityReport(firstDay, today, totals, daily, [], []);

        using var events = Command(connection, $$"""
            SELECT name, count() AS total FROM {{table}}
            WHERE {{scope}} {{pageMatch}} GROUP BY name ORDER BY total DESC, name LIMIT 50
            """, projectId, firstDay, until, page);
        var eventTypes = await ReadCountsAsync(events, ct);

        using var pages = Command(connection, $$"""
            SELECT {{Page}} AS page_path, count() AS total FROM {{table}}
            WHERE {{scope}} AND name = '$pageview' AND notEmpty(ifNull(url, ''))
            GROUP BY page_path ORDER BY total DESC, page_path LIMIT 60
            """, projectId, firstDay, until);
        var topPages = await ReadCountsAsync(pages, ct);
        return new ActivityReport(firstDay, today, totals, daily, eventTypes,
            topPages.Where(row => row.Key is { Length: > 0 and <= 512 } && !row.Key.Any(char.IsControl)).ToArray());
    }

    public async Task<IReadOnlyList<CohortCount>> ReadRetentionAsync(string projectId, DateOnly firstDay, DateTimeOffset until,
        CancellationToken cancellationToken)
    {
        using var connection = CreateConnection();
        await connection.OpenAsync(cancellationToken);
        var table = ClickHouseSchema.EventsTable(options.Value);
        using var command = Command(connection, $$"""
            SELECT toString(cohort_day), dateDiff('day', cohort_day, active_day) AS day_offset, count()
            FROM
            (
                SELECT min({{Day}}) AS cohort_day, groupUniqArrayIf(31)({{Day}}, {{Start}}) AS active_days
                FROM {{table}} WHERE project_id = {pid:String} AND {{End}} AND {{Activity}} AND anonymous_id != ''
                GROUP BY anonymous_id
                HAVING cohort_day >= toDate({first_day:String})
            )
            ARRAY JOIN active_days AS active_day
            GROUP BY cohort_day, day_offset
            """, projectId, firstDay, until);
        var rows = new List<CohortCount>();
        using var result = await command.ExecuteReaderAsync(cancellationToken);
        while (await result.ReadAsync(cancellationToken))
            rows.Add(new CohortCount(ReadDay(result, 0), Convert.ToInt32(result.GetValue(1)), Long(result, 2)));
        return rows;
    }

    public async Task<VendorTrafficReport> ReadVendorTrafficAsync(string projectId, DateOnly firstDay, DateOnly today,
        DateTimeOffset until, string vendor, string profile, CancellationToken cancellationToken)
    {
        using var connection = CreateConnection();
        await connection.OpenAsync(cancellationToken);
        var table = ClickHouseSchema.EventsTable(options.Value);
        using var command = Command(connection, $$"""
            SELECT GROUPING(referral_id) AS total, referral_id,
                   countIf(is_view), uniqExactIf(anonymous_id, is_view AND anonymous_id != ''),
                   countIf(notEmpty(referral_id)), uniqExactIf(anonymous_id, notEmpty(referral_id) AND anonymous_id != '')
            FROM
            (
                SELECT anonymous_id,
                       name = '$pageview' AND match(path(ifNull(url, '')), concat('^', {profile:String}, '(-[^/]*)?/?$')) AS is_view,
                       if(name = '$vendor_referral' AND JSONExtractString(properties, 'vendor_ref') = {vendor:String}
                          AND match(JSONExtractString(properties, 'link_id'), '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'),
                          JSONExtractString(properties, 'link_id'), '') AS referral_id
                FROM {{table}}
                WHERE project_id = {pid:String} AND {{Start}} AND {{End}} AND name IN ('$pageview', '$vendor_referral')
            )
            WHERE is_view OR notEmpty(referral_id)
            GROUP BY GROUPING SETS ((referral_id), ())
            ORDER BY total DESC, countIf(notEmpty(referral_id)) DESC, referral_id
            LIMIT 102
            """, projectId, firstDay, until, vendor: vendor, profile: profile);
        var links = new List<VendorReferralCount>();
        var summary = new VendorTrafficReport(firstDay, today, 0, 0, 0, 0, links);
        using var result = await command.ExecuteReaderAsync(cancellationToken);
        while (await result.ReadAsync(cancellationToken))
        {
            if (Long(result, 0) != 0)
                summary = summary with { PageViews = Long(result, 2), PageVisitors = Long(result, 3), LinkEntries = Long(result, 4), LinkVisitors = Long(result, 5) };
            else if (!result.IsDBNull(1) && result.GetString(1) is { Length: > 0 } id)
                links.Add(new VendorReferralCount(id, Long(result, 4), Long(result, 5)));
        }
        return summary with { Links = links.Take(100).ToArray(), LinksCapped = links.Count > 100 };
    }

    private static DateOnly ReadDay(DbDataReader reader, int index) =>
        DateOnly.ParseExact(reader.GetString(index), "yyyy-MM-dd", CultureInfo.InvariantCulture);

    private static long Long(DbDataReader reader, int index) => Convert.ToInt64(reader.GetValue(index), CultureInfo.InvariantCulture);

    private static async Task<IReadOnlyList<ActivityCount>> ReadCountsAsync(DbCommand command, CancellationToken ct)
    {
        using var result = await command.ExecuteReaderAsync(ct);
        var rows = new List<ActivityCount>();
        while (await result.ReadAsync(ct)) rows.Add(new ActivityCount(result.GetString(0), Long(result, 1)));
        return rows;
    }

    private static DbCommand Command(ClickHouseConnection connection, string sql, string projectId, DateOnly firstDay,
        DateTimeOffset until, string? page = null, string? goal = null, string? vendor = null, string? profile = null)
    {
        var command = connection.CreateCommand();
        command.CommandText = sql;
        Bind("pid", projectId);
        Bind("first_day", firstDay.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture));
        Bind("end_ms", until.ToUnixTimeMilliseconds());
        if (page is not null) Bind("page", page);
        if (goal is not null) Bind("goal", goal);
        if (vendor is not null) Bind("vendor", vendor);
        if (profile is not null) Bind("profile", profile);
        return command;

        void Bind(string name, object value)
        {
            var parameter = command.CreateParameter();
            parameter.ParameterName = name;
            parameter.Value = value;
            command.Parameters.Add(parameter);
        }
    }
}
