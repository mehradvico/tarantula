using System.Globalization;
using ClickHouse.Client.ADO;
using Microsoft.Extensions.Options;
using Tarantula.Application.Abstractions;
using Tarantula.Infrastructure.ClickHouse;

namespace Tarantula.Infrastructure.Marketing;

/// <summary>Counts observed consented landing sessions, never clicks or inferred historical visits.</summary>
public sealed class CampaignLinkReader(IHttpClientFactory clients, IOptions<ClickHouseOptions> options)
    : ICampaignLinkReader
{
    private const int Limit = 2000;
    public async Task<CampaignLinkData> ReadAsync(string projectId, DateTimeOffset start,
        DateTimeOffset end, CancellationToken cancellationToken)
    {
        using var connection = new ClickHouseConnection(options.Value.ConnectionString,
            clients.CreateClient(ClickHouseEventStore.HttpClientName));
        await connection.OpenAsync(cancellationToken);
        using var command = connection.CreateCommand();
        command.CommandTimeout = 30;
        var table = ClickHouseSchema.EventsTable(options.Value);
        command.CommandText = $$"""
            SELECT campaign_id, source, medium, campaign, content, count() AS sessions
            FROM (
                SELECT session_id, minIf(received_at,name='$pageview') AS started,
                    argMinIf(JSONExtractString(if(isValidJSON(properties),properties,'{}'),'utm_id'),tuple(received_at,id),name='$campaign' AND consent IN (2,3)) AS campaign_id,
                    argMinIf(JSONExtractString(if(isValidJSON(properties),properties,'{}'),'utm_source'),tuple(received_at,id),name='$campaign' AND consent IN (2,3)) AS source,
                    argMinIf(JSONExtractString(if(isValidJSON(properties),properties,'{}'),'utm_medium'),tuple(received_at,id),name='$campaign' AND consent IN (2,3)) AS medium,
                    argMinIf(JSONExtractString(if(isValidJSON(properties),properties,'{}'),'utm_campaign'),tuple(received_at,id),name='$campaign' AND consent IN (2,3)) AS campaign,
                    argMinIf(JSONExtractString(if(isValidJSON(properties),properties,'{}'),'utm_content'),tuple(received_at,id),name='$campaign' AND consent IN (2,3)) AS content
                FROM (SELECT * FROM {{table}}
                    WHERE project_id={pid:String} AND received_at<{end:DateTime64(3)}
                        AND consent IN (1,2,3) AND session_id!='' AND name IN ('$pageview','$campaign')
                    ORDER BY received_at,id LIMIT 1 BY id)
                GROUP BY session_id
                HAVING countIf(name='$pageview')>0 AND started>={start:DateTime64(3)}
                    AND campaign_id!='' AND source!=''
            )
            GROUP BY campaign_id,source,medium,campaign,content
            ORDER BY campaign_id,source,medium,campaign,content LIMIT {{Limit + 1}}
            SETTINGS max_execution_time=20,max_memory_usage=134217728,
                max_rows_to_read=2000000,read_overflow_mode='throw'
            """;
        Add(command, "pid", projectId); Add(command, "start", start.UtcDateTime); Add(command, "end", end.UtcDateTime);
        using var records = await command.ExecuteReaderAsync(cancellationToken);
        var output = new List<CampaignLinkSessions>();
        var truncated = false;
        var groups = 0;
        while (await records.ReadAsync(cancellationToken))
        {
            if (++groups > Limit) { truncated = true; break; }
            var tags = Enumerable.Range(0, 5).Select(i => records.GetString(i)).ToArray();
            if (tags.Any(tag => tag.Length > 0 && MarketingDimensions.CampaignTag(tag) != tag))
            { truncated = true; continue; }
            var count = Convert.ToInt64(records.GetValue(5), CultureInfo.InvariantCulture);
            output.Add(new(tags[0], tags[1], tags[2], tags[3], tags[4], count));
        }
        return new(output, truncated);
    }
    private static void Add(System.Data.Common.DbCommand command, string name, object value)
    {
        var parameter = command.CreateParameter(); parameter.ParameterName = name;
        parameter.Value = value; command.Parameters.Add(parameter);
    }
}
