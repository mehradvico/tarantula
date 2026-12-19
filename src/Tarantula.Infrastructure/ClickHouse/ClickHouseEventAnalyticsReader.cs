using System.Data.Common;
using ClickHouse.Client.ADO;
using Microsoft.Extensions.Options;
using Tarantula.Application.Abstractions;

namespace Tarantula.Infrastructure.ClickHouse;

internal sealed class ClickHouseEventAnalyticsReader(
    IHttpClientFactory httpClientFactory,
    IOptions<ClickHouseOptions> options) : IEventAnalyticsReader
{
    private readonly ClickHouseOptions _options = options.Value;

    public async Task<EventAnalyticsData> GetAsync(string projectId, int days, string? page, CancellationToken cancellationToken)
    {
        var table = ClickHouseSchema.EventsTable(_options);
        var pageFilter = page is null ? "" : "AND isNotNull(url) AND path(assumeNotNull(url)) = {page:String}";
        using var connection = new ClickHouseConnection(
            _options.ConnectionString, httpClientFactory.CreateClient(ClickHouseEventStore.HttpClientName));
        await connection.OpenAsync(cancellationToken);

        long users;
        long sessions;
        long pageViews;
        long events;
        using (var summary = Command(connection, $$"""
            SELECT uniqExact(anonymous_id), uniqExact(session_id),
                   countIf(name = '$pageview'), countIf(name NOT IN ('$heartbeat','$page_engagement'))
            FROM {{table}}
            WHERE project_id = {pid:String}
              AND received_at >= now64(3) - toIntervalDay({days:UInt32})
              {{pageFilter}}
            """, projectId, days, page))
        using (var summaryRows = await summary.ExecuteReaderAsync(cancellationToken))
        {
            await summaryRows.ReadAsync(cancellationToken);
            users = Convert.ToInt64(summaryRows.GetValue(0));
            sessions = Convert.ToInt64(summaryRows.GetValue(1));
            pageViews = Convert.ToInt64(summaryRows.GetValue(2));
            events = Convert.ToInt64(summaryRows.GetValue(3));
        }

        var daily = new List<AnalyticsDay>();
        using (var command = Command(connection, $$"""
            SELECT toString(toDate(toTimeZone(received_at, 'Asia/Tehran'))) AS day,
                   uniqExact(anonymous_id), uniqExact(session_id),
                   countIf(name = '$pageview'), countIf(name NOT IN ('$heartbeat','$page_engagement'))
            FROM {{table}}
            WHERE project_id = {pid:String}
              AND received_at >= now64(3) - toIntervalDay({days:UInt32})
              {{pageFilter}}
            GROUP BY day ORDER BY day
            """, projectId, days, page))
        using (var rows = await command.ExecuteReaderAsync(cancellationToken))
        {
            while (await rows.ReadAsync(cancellationToken))
                daily.Add(new AnalyticsDay(rows.GetString(0), Convert.ToInt64(rows.GetValue(1)),
                    Convert.ToInt64(rows.GetValue(2)), Convert.ToInt64(rows.GetValue(3)), Convert.ToInt64(rows.GetValue(4))));
        }

        var topPages = new List<AnalyticsPage>();
        using (var command = Command(connection, $$"""
            SELECT path(assumeNotNull(url)) AS page_path, count() AS views, uniqExact(anonymous_id)
            FROM {{table}}
            WHERE project_id = {pid:String}
              AND received_at >= now64(3) - toIntervalDay({days:UInt32})
              AND name = '$pageview' AND isNotNull(url)
              {{pageFilter}}
            GROUP BY page_path ORDER BY views DESC, page_path ASC LIMIT 30
            """, projectId, days, page))
        using (var rows = await command.ExecuteReaderAsync(cancellationToken))
        {
            while (await rows.ReadAsync(cancellationToken))
                topPages.Add(new AnalyticsPage(rows.GetString(0), Convert.ToInt64(rows.GetValue(1)), Convert.ToInt64(rows.GetValue(2))));
        }

        var eventTypes = new List<AnalyticsEvent>();
        using (var command = Command(connection, $$"""
            SELECT name, count() AS n
            FROM {{table}}
            WHERE project_id = {pid:String}
              AND received_at >= now64(3) - toIntervalDay({days:UInt32})
              AND name NOT IN ('$heartbeat','$page_engagement')
              {{pageFilter}}
            GROUP BY name ORDER BY n DESC, name ASC LIMIT 20
            """, projectId, days, page))
        using (var rows = await command.ExecuteReaderAsync(cancellationToken))
        {
            while (await rows.ReadAsync(cancellationToken))
                eventTypes.Add(new AnalyticsEvent(rows.GetString(0), Convert.ToInt64(rows.GetValue(1))));
        }

        return new EventAnalyticsData(users, sessions, pageViews, events, daily, topPages, eventTypes);
    }

    private static DbCommand Command(ClickHouseConnection connection, string sql, string projectId, int days, string? page)
    {
        var command = connection.CreateCommand();
        command.CommandText = sql;
        AddParameter(command, "pid", projectId);
        AddParameter(command, "days", (uint)days);
        if (page is not null) AddParameter(command, "page", page);
        return command;
    }

    private static void AddParameter(DbCommand command, string name, object value)
    {
        var parameter = command.CreateParameter();
        parameter.ParameterName = name;
        parameter.Value = value;
        command.Parameters.Add(parameter);
    }
}
