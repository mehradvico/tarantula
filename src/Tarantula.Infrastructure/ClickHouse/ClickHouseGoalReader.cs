using System.Data.Common;
using ClickHouse.Client.ADO;
using Microsoft.Extensions.Options;
using Tarantula.Application.Abstractions;

namespace Tarantula.Infrastructure.ClickHouse;

internal sealed class ClickHouseGoalReader(
    IHttpClientFactory httpClientFactory,
    IOptions<ClickHouseOptions> options) : IGoalReader
{
    private readonly ClickHouseOptions _options = options.Value;

    public async Task<GoalData> GetAsync(string projectId, int days, string eventName, CancellationToken cancellationToken)
    {
        var table = ClickHouseSchema.EventsTable(_options);
        using var connection = new ClickHouseConnection(
            _options.ConnectionString, httpClientFactory.CreateClient(ClickHouseEventStore.HttpClientName));
        await connection.OpenAsync(cancellationToken);

        long sessions;
        long conversions;
        long convertingSessions;
        using (var command = Command(connection, $$"""
            SELECT uniqExact(session_id), countIf(name = {goal:String}),
                   uniqExactIf(session_id, name = {goal:String})
            FROM {{table}}
            WHERE project_id = {pid:String}
              AND received_at >= now64(3) - toIntervalDay({days:UInt32})
            """, projectId, days, eventName))
        using (var rows = await command.ExecuteReaderAsync(cancellationToken))
        {
            await rows.ReadAsync(cancellationToken);
            sessions = Convert.ToInt64(rows.GetValue(0));
            conversions = Convert.ToInt64(rows.GetValue(1));
            convertingSessions = Convert.ToInt64(rows.GetValue(2));
        }

        var daily = new List<GoalDay>();
        using (var command = Command(connection, $$"""
            SELECT toString(toDate(toTimeZone(received_at, 'Asia/Tehran'))) AS day,
                   count() AS conversions, uniqExact(session_id) AS converting_sessions
            FROM {{table}}
            WHERE project_id = {pid:String}
              AND received_at >= now64(3) - toIntervalDay({days:UInt32})
              AND name = {goal:String}
            GROUP BY day ORDER BY day
            """, projectId, days, eventName))
        using (var rows = await command.ExecuteReaderAsync(cancellationToken))
        {
            while (await rows.ReadAsync(cancellationToken))
                daily.Add(new GoalDay(rows.GetString(0), Convert.ToInt64(rows.GetValue(1)), Convert.ToInt64(rows.GetValue(2))));
        }

        return new GoalData(sessions, conversions, convertingSessions, daily);
    }

    private static DbCommand Command(ClickHouseConnection connection, string sql, string projectId, int days, string eventName)
    {
        var command = connection.CreateCommand();
        command.CommandText = sql;
        Add(command, "pid", projectId);
        Add(command, "days", (uint)days);
        Add(command, "goal", eventName);
        return command;
    }

    private static void Add(DbCommand command, string name, object value)
    {
        var parameter = command.CreateParameter();
        parameter.ParameterName = name;
        parameter.Value = value;
        command.Parameters.Add(parameter);
    }
}
