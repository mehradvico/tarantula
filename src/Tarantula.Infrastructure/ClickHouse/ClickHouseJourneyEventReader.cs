using System.Data.Common;
using System.Runtime.CompilerServices;
using System.Text.Json;
using ClickHouse.Client.ADO;
using Microsoft.Extensions.Options;
using Tarantula.Application.Abstractions;

namespace Tarantula.Infrastructure.ClickHouse;

internal sealed class ClickHouseJourneyEventReader(
    IHttpClientFactory clients, IOptions<ClickHouseOptions> options) : IJourneyEventReader
{
    public async IAsyncEnumerable<JourneyEvent> ReadFlowAsync(
        string projectId, DateTimeOffset from, DateTimeOffset until, int limit,
        [EnumeratorCancellation] CancellationToken cancellationToken)
    {
        var config = options.Value;
        using var connection = new ClickHouseConnection(
            config.ConnectionString, clients.CreateClient(ClickHouseEventStore.HttpClientName));
        await connection.OpenAsync(cancellationToken);
        using var command = connection.CreateCommand();
        command.CommandText = $$"""
            SELECT session_id, anonymous_id, name, url,
                   tupleElement(min(tuple(occurred_ms, received_ms, event_id)), 1) AS occurred,
                   max(last_activity_ms) AS last_activity
            FROM
            (
                SELECT session_id, anonymous_id, name, url,
                       toUnixTimestamp64Milli(occurred_at) AS occurred_ms,
                       toUnixTimestamp64Milli(received_at) AS received_ms, id AS event_id,
                       countIf(name = '$pageview') OVER
                       (
                           PARTITION BY session_id, anonymous_id ORDER BY occurred_at, received_at, id
                           ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
                       ) AS page_visit,
                       toUnixTimestamp64Milli(max(occurred_at) OVER (PARTITION BY session_id, anonymous_id)) AS last_activity_ms
                FROM {{ClickHouseSchema.EventsTable(config)}}
                WHERE project_id = {pid:String}
                  AND occurred_at >= fromUnixTimestamp64Milli({start_ms:Int64})
                  AND occurred_at < fromUnixTimestamp64Milli({end_ms:Int64})
            )
            WHERE page_visit > 0 AND
                  (name IN ('$pageview', '$click', '$rageclick', '$error', '$javascript_error', '$unhandled_rejection',
                       'error', 'api_error', 'checkout_error', 'add_to_cart', 'begin_checkout', 'checkout_started',
                       'purchase', 'booking_started', 'booking_slot_selected', 'booking_payment_started',
                       'booking_payment_start', 'begin_booking_payment', 'booking_paid', 'checkout_outcome_unknown')
                   OR endsWith(name, '_failed'))
            GROUP BY session_id, anonymous_id, page_visit, name, url
            ORDER BY session_id, anonymous_id, min(tuple(occurred_ms, received_ms, event_id))
            LIMIT {max_rows:UInt32}
            """;
        AddWindow(command, projectId, from, until, limit);
        using var reader = await command.ExecuteReaderAsync(cancellationToken);
        while (await reader.ReadAsync(cancellationToken))
            yield return new JourneyEvent(reader.GetString(0), reader.GetString(1), reader.GetString(2),
                reader.IsDBNull(3) ? null : reader.GetString(3), DateTimeOffset.FromUnixTimeMilliseconds(reader.GetInt64(4)),
                SessionLastActivity: DateTimeOffset.FromUnixTimeMilliseconds(reader.GetInt64(5)));
    }

    public async IAsyncEnumerable<JourneyEvent> ReadProductAsync(
        string projectId, DateTimeOffset from, DateTimeOffset until, int limit,
        [EnumeratorCancellation] CancellationToken cancellationToken)
    {
        var config = options.Value;
        using var connection = new ClickHouseConnection(
            config.ConnectionString, clients.CreateClient(ClickHouseEventStore.HttpClientName));
        await connection.OpenAsync(cancellationToken);
        using var command = connection.CreateCommand();
        command.CommandText = $$"""
            SELECT session_id, anonymous_id, name, toUnixTimestamp64Milli(occurred_at), country,
                   JSONExtractString(campaign_json, 'utm_source'),
                   JSONExtractString(campaign_json, 'utm_medium'),
                   JSONExtractString(campaign_json, 'utm_campaign'),
                   toUnixTimestamp64Milli(last_activity)
            FROM
            (
                SELECT session_id, anonymous_id, name, occurred_at, received_at, id,
                       if(name IN ('$campaign', '$pageview'), properties, '') AS campaign_json,
                       max(occurred_at) OVER session_window AS last_activity,
                       argMinIf(ifNull(country_code, ''), tuple(occurred_at, received_at, id),
                           match(ifNull(country_code, ''), '^[A-Za-z]{2}$')) OVER session_window AS country
                FROM {{ClickHouseSchema.EventsTable(config)}}
                WHERE project_id = {pid:String}
                  AND occurred_at >= fromUnixTimestamp64Milli({start_ms:Int64})
                  AND occurred_at < fromUnixTimestamp64Milli({end_ms:Int64})
                WINDOW session_window AS (PARTITION BY session_id, anonymous_id)
            )
            WHERE name IN ('$pageview', '$campaign', '$error', '$javascript_error', '$unhandled_rejection', 'api_error',
                           'search', 'view_search_results', 'view_item', 'add_to_cart', 'view_cart', 'add_to_wishlist',
                           'view_service', 'booking_started', 'booking_slot_selected', 'booking_payment_started',
                           'booking_payment_start', 'begin_booking_payment', 'booking_paid', 'begin_checkout', 'checkout_started',
                           'purchase', 'checkout_outcome_unknown')
               OR endsWith(name, '_failed') OR startsWith(name, 'checkout_feedback_')
            ORDER BY session_id, anonymous_id, occurred_at, received_at, id
            LIMIT {max_rows:UInt32}
            """;
        AddWindow(command, projectId, from, until, limit);
        using var reader = await command.ExecuteReaderAsync(cancellationToken);
        while (await reader.ReadAsync(cancellationToken))
        {
            var source = reader.GetString(5);
            var campaign = source.Length > 0 ? new CampaignTouch(source, reader.GetString(6), reader.GetString(7)) : null;
            yield return new JourneyEvent(reader.GetString(0), reader.GetString(1), reader.GetString(2), Url: null,
                DateTimeOffset.FromUnixTimeMilliseconds(reader.GetInt64(3)), reader.GetString(4), campaign,
                SessionLastActivity: DateTimeOffset.FromUnixTimeMilliseconds(reader.GetInt64(8)));
        }
    }

    public async IAsyncEnumerable<JourneyEvent> ReadAsync(
        string projectId, DateTimeOffset from, DateTimeOffset until, int limit,
        [EnumeratorCancellation] CancellationToken cancellationToken, bool includeGeometry = false, ExperimentEventFilter? experiment = null)
    {
        var config = options.Value;
        using var connection = new ClickHouseConnection(
            config.ConnectionString, clients.CreateClient(ClickHouseEventStore.HttpClientName));
        await connection.OpenAsync(cancellationToken);
        using var command = connection.CreateCommand();
        const string experimentWhere = """
            AND (name = {experiment_goal:String} OR
                 (name = 'experiment_exposure' AND JSONExtractString(properties, 'experiment') = {experiment_key:String}
                  AND JSONExtractUInt(properties, 'revision') = {experiment_version:UInt64}))
            """;
        command.CommandText = $$"""
            SELECT session_id, anonymous_id, name, url, toUnixTimestamp64Milli(occurred_at), country_code,
                   if(name IN ('$campaign', '$pageview'), JSONExtractString(properties, 'utm_source'), ''),
                   if(name IN ('$campaign', '$pageview'), JSONExtractString(properties, 'utm_medium'), ''),
                   if(name IN ('$campaign', '$pageview'), JSONExtractString(properties, 'utm_campaign'), ''),
                   {{(includeGeometry ? "if(name IN ('$click', '$scroll'), properties, '')" : "''")}},
                   {{(experiment is null ? "''" : "if(name = 'experiment_exposure', JSONExtractString(properties, 'variant'), '')")}}
            FROM {{ClickHouseSchema.EventsTable(config)}}
            WHERE project_id = {pid:String}
              AND occurred_at >= fromUnixTimestamp64Milli({start_ms:Int64})
              AND occurred_at < fromUnixTimestamp64Milli({end_ms:Int64})
              {{(experiment is null ? "" : experimentWhere)}}
            ORDER BY session_id, anonymous_id, occurred_at, received_at, id
            LIMIT {max_rows:UInt32}
            """;
        AddWindow(command, projectId, from, until, limit);
        if (experiment is not null)
        {
            AddParameter(command, "experiment_goal", experiment.Goal);
            AddParameter(command, "experiment_key", experiment.Key);
            AddParameter(command, "experiment_version", (ulong)experiment.Version);
        }

        using var reader = await command.ExecuteReaderAsync(cancellationToken);
        while (await reader.ReadAsync(cancellationToken))
        {
            var name = reader.GetString(2);
            var url = reader.IsDBNull(3) ? null : reader.GetString(3);
            var source = reader.GetString(6);
            var campaign = source.Length > 0 ? new CampaignTouch(source, reader.GetString(7), reader.GetString(8)) : null;
            yield return new JourneyEvent(reader.GetString(0), reader.GetString(1), name, url,
                DateTimeOffset.FromUnixTimeMilliseconds(reader.GetInt64(4)), reader.IsDBNull(5) ? null : reader.GetString(5), campaign,
                includeGeometry ? ReadGeometry(reader.GetString(9)) : null,
                experiment is not null && name == "experiment_exposure" ? reader.GetString(10) : null);
        }
    }

    private static InteractionGeometry? ReadGeometry(string json)
    {
        if (json.Length == 0) return null;
        try
        {
            using var document = JsonDocument.Parse(json);
            if (document.RootElement.ValueKind != JsonValueKind.Object) return null;
            return new InteractionGeometry(Number("x"), Number("y"), Number("pageWidth"), Number("pageHeight"), Number("viewportWidth"), Number("depth"));

            double? Number(string name) => document.RootElement.TryGetProperty(name, out var value)
                && value.ValueKind == JsonValueKind.Number && value.TryGetDouble(out var number) && double.IsFinite(number) ? number : null;
        }
        catch (JsonException)
        {
            return null;
        }
    }

    private static void AddParameter(DbCommand command, string name, object value)
    {
        var parameter = command.CreateParameter();
        parameter.ParameterName = name;
        parameter.Value = value;
        command.Parameters.Add(parameter);
    }

    private static void AddWindow(DbCommand command, string projectId, DateTimeOffset from, DateTimeOffset until, int limit)
    {
        AddParameter(command, "pid", projectId);
        AddParameter(command, "start_ms", from.ToUnixTimeMilliseconds());
        AddParameter(command, "end_ms", until.ToUnixTimeMilliseconds());
        AddParameter(command, "max_rows", (uint)limit);
    }
}
