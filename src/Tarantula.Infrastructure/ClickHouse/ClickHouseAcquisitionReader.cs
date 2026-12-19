using ClickHouse.Client.ADO;
using Microsoft.Extensions.Options;
using Tarantula.Application.Abstractions;

namespace Tarantula.Infrastructure.ClickHouse;

/// <summary>
/// Attributes each session to its first page view in the selected window. UTM comes from a
/// privacy-safe $campaign event or a historical page URL. No URL or referrer leaves this reader.
/// </summary>
internal sealed class ClickHouseAcquisitionReader(
    IHttpClientFactory httpClientFactory,
    IOptions<ClickHouseOptions> options) : IAcquisitionReader
{
    private readonly ClickHouseOptions _options = options.Value;

    public async Task<IReadOnlyList<AcquisitionChannel>> GetAsync(string projectId, int days, CancellationToken cancellationToken)
    {
        var table = ClickHouseSchema.EventsTable(_options);
        using var connection = new ClickHouseConnection(
            _options.ConnectionString, httpClientFactory.CreateClient(ClickHouseEventStore.HttpClientName));
        await connection.OpenAsync(cancellationToken);

        using var command = connection.CreateCommand();
        command.CommandText = $$"""
            WITH landings AS
            (
                SELECT anonymous_id, session_id,
                       argMinIf(ifNull(url, ''), tuple(received_at, occurred_at, id), name = '$pageview') AS landing_url,
                       argMinIf(ifNull(referrer, ''), tuple(received_at, occurred_at, id), name = '$pageview') AS landing_referrer,
                       argMinIf(JSONExtractString(properties, 'utm_source'), tuple(received_at, occurred_at, id), name = '$campaign') AS event_source,
                       argMinIf(JSONExtractString(properties, 'utm_medium'), tuple(received_at, occurred_at, id), name = '$campaign') AS event_medium,
                       argMinIf(JSONExtractString(properties, 'utm_campaign'), tuple(received_at, occurred_at, id), name = '$campaign') AS event_campaign
                FROM {{table}}
                WHERE project_id = {pid:String}
                  AND received_at >= now64(3) - toIntervalDay({days:UInt32})
                  AND name IN ('$pageview', '$campaign')
                GROUP BY anonymous_id, session_id
                HAVING countIf(name = '$pageview') > 0
            ),
            parameters AS
            (
                SELECT anonymous_id, session_id,
                       if(event_source != '', event_source,
                          substringUTF8(decodeURLFormComponent(extractURLParameter(landing_url, 'utm_source')), 1, 120)) AS utm_source,
                       if(event_medium != '', event_medium,
                          substringUTF8(decodeURLFormComponent(extractURLParameter(landing_url, 'utm_medium')), 1, 120)) AS utm_medium,
                       if(event_campaign != '', event_campaign,
                          substringUTF8(decodeURLFormComponent(extractURLParameter(landing_url, 'utm_campaign')), 1, 120)) AS utm_campaign,
                       if(domainWithoutWWW(landing_referrer) != domainWithoutWWW(landing_url),
                          domainWithoutWWW(landing_referrer), '') AS external_referrer
                FROM landings
            ),
            channels AS
            (
                SELECT anonymous_id, session_id,
                       if(utm_source != '', utm_source, if(external_referrer != '', external_referrer, '(direct)')) AS source,
                       if(utm_source != '', if(utm_medium != '', utm_medium, '(not set)'),
                          if(external_referrer != '', 'referral', '(none)')) AS medium,
                       if(utm_source != '' AND utm_campaign != '', utm_campaign, '(not set)') AS campaign,
                       if(utm_source != '', 'campaign', if(external_referrer != '', 'referral', 'direct')) AS kind
                FROM parameters
            )
            SELECT source, medium, campaign, kind, count() AS sessions, uniqExact(anonymous_id) AS users
            FROM channels
            GROUP BY source, medium, campaign, kind
            ORDER BY sessions DESC, source ASC, medium ASC, campaign ASC
            """;
        var pid = command.CreateParameter();
        pid.ParameterName = "pid";
        pid.Value = projectId;
        command.Parameters.Add(pid);
        var window = command.CreateParameter();
        window.ParameterName = "days";
        window.Value = (uint)days;
        command.Parameters.Add(window);

        var channels = new List<AcquisitionChannel>();
        using var rows = await command.ExecuteReaderAsync(cancellationToken);
        while (await rows.ReadAsync(cancellationToken))
            channels.Add(new AcquisitionChannel(
                rows.GetString(0), rows.GetString(1), rows.GetString(2), rows.GetString(3),
                Convert.ToInt64(rows.GetValue(4)), Convert.ToInt64(rows.GetValue(5))));
        return channels;
    }
}
