using System.Data.Common;
using ClickHouse.Client.ADO;
using Microsoft.Extensions.Options;
using Tarantula.Application.Abstractions;

namespace Tarantula.Infrastructure.ClickHouse;

internal sealed class ClickHouseEcommerceReader(
    IHttpClientFactory httpClientFactory,
    IOptions<ClickHouseOptions> options) : IEcommerceReader
{
    private readonly ClickHouseOptions _options = options.Value;

    public async Task<EcommerceData> GetAsync(string projectId, int days, CancellationToken cancellationToken)
    {
        var table = ClickHouseSchema.EventsTable(_options);
        using var connection = new ClickHouseConnection(
            _options.ConnectionString, httpClientFactory.CreateClient(ClickHouseEventStore.HttpClientName));
        await connection.OpenAsync(cancellationToken);

        // Queue retries share id. Paid telemetry additionally shares an exact transaction identity
        // across callbacks/sessions; missing keys remain distinct event observations, never financial proof.
        var facts = $$"""
            SELECT * FROM
            (
                SELECT *, if(name IN ('purchase','booking_paid') AND consent IN (2,3)
                    AND match(JSONExtractString(if(isValidJSON(properties),properties,'{}'),'payment_id'),'^[1-9][0-9]{0,18}$'),
                    concat(name,':payment:',JSONExtractString(if(isValidJSON(properties),properties,'{}'),'payment_id')),
                    if(name IN ('purchase','booking_paid') AND consent IN (2,3)
                        AND match(JSONExtractString(if(isValidJSON(properties),properties,'{}'),'transaction_id'),'^[A-Za-z0-9_-]{1,80}$'),
                        concat(name,':transaction:',JSONExtractString(if(isValidJSON(properties),properties,'{}'),'transaction_id')),
                        concat('event:',toString(id)))) AS commerce_identity
                FROM {{table}} WHERE project_id={pid:String}
                    AND received_at >= now64(3) - toIntervalDay({days:UInt32}) AND consent IN (1,2,3)
                ORDER BY received_at,id LIMIT 1 BY id
            ) ORDER BY received_at,id LIMIT 1 BY commerce_identity
            """;
        long bookings;
        long itemViews;
        long cartAdds;
        long checkouts;
        long purchases;
        long refunds;
        long purchasingSessions;
        using (var command = Command(connection, $$"""
            SELECT countIf(name = 'view_item'), countIf(name = 'add_to_cart'),
                   countIf(name = 'begin_checkout'), countIf(name = 'purchase'),
                   countIf(name = 'refund'), uniqExactIf(session_id, name = 'purchase'), countIf(name = 'booking_paid')
            FROM ({{facts}})
            WHERE project_id = {pid:String}
              AND received_at >= now64(3) - toIntervalDay({days:UInt32})
            """, projectId, days))
        using (var rows = await command.ExecuteReaderAsync(cancellationToken))
        {
            await rows.ReadAsync(cancellationToken);
            itemViews = Convert.ToInt64(rows.GetValue(0));
            cartAdds = Convert.ToInt64(rows.GetValue(1));
            checkouts = Convert.ToInt64(rows.GetValue(2));
            purchases = Convert.ToInt64(rows.GetValue(3));
            refunds = Convert.ToInt64(rows.GetValue(4));
            purchasingSessions = Convert.ToInt64(rows.GetValue(5));
            bookings = Convert.ToInt64(rows.GetValue(6));
        }

        var revenue = new List<EcommerceRevenue>();
        using (var command = Command(connection, $$"""
            SELECT currency,
                   sumIf(ifNull(amount, 0.), name = 'purchase' AND money_valid),
                   sumIf(ifNull(amount, 0.), name = 'refund' AND money_valid),
                   countIf(name = 'purchase' AND NOT money_valid),
                   countIf(name = 'refund' AND NOT money_valid)
            FROM
            (
                SELECT name, amount,
                       if(match(raw_currency, '^[A-Z]{3}$'), raw_currency, '(unspecified)') AS currency,
                       match(raw_currency, '^[A-Z]{3}$') AND isNotNull(amount)
                           AND isFinite(ifNull(amount, 0.)) AND ifNull(amount, -1.) >= 0 AS money_valid
                FROM
                (
                    SELECT name,
                           upperUTF8(trimBoth(JSONExtractString(safe_properties, 'currency'))) AS raw_currency,
                           toFloat64OrNull(JSONExtractRaw(safe_properties, 'value')) AS amount
                    FROM
                    (
                        SELECT name, if(isValidJSON(properties), properties, '{}') AS safe_properties
                        FROM ({{facts}})
                        WHERE project_id = {pid:String}
                          AND received_at >= now64(3) - toIntervalDay({days:UInt32})
                          AND name IN ('purchase', 'refund')
                    )
                )
            )
            GROUP BY currency ORDER BY currency
            """, projectId, days))
        using (var rows = await command.ExecuteReaderAsync(cancellationToken))
        {
            while (await rows.ReadAsync(cancellationToken))
                revenue.Add(EcommerceRevenue.FromCoverage(rows.GetString(0), Convert.ToDouble(rows.GetValue(1)),
                    Convert.ToDouble(rows.GetValue(2)), Convert.ToInt64(rows.GetValue(3)), Convert.ToInt64(rows.GetValue(4))));
        }

        var items = new List<EcommerceItem>();
        using (var command = Command(connection, $$"""
            SELECT item_id, sum(quantity) AS units
            FROM
            (
                SELECT JSONExtractString(item, 'item_id') AS item_id,
                       greatest(0, JSONExtractInt(item, 'quantity')) AS quantity
                FROM ({{facts}})
                ARRAY JOIN JSONExtractArrayRaw(properties, 'items') AS item
                WHERE project_id = {pid:String}
                  AND received_at >= now64(3) - toIntervalDay({days:UInt32})
                  AND name = 'purchase'
            )
            WHERE item_id != ''
            GROUP BY item_id ORDER BY units DESC, item_id ASC LIMIT 20
            """, projectId, days))
        using (var rows = await command.ExecuteReaderAsync(cancellationToken))
        {
            while (await rows.ReadAsync(cancellationToken))
                items.Add(new EcommerceItem(rows.GetString(0), Convert.ToInt64(rows.GetValue(1))));
        }

        return new EcommerceData(itemViews, cartAdds, checkouts, purchases, refunds, purchasingSessions, revenue, items, bookings);
    }

    private static DbCommand Command(ClickHouseConnection connection, string sql, string projectId, int days)
    {
        var command = connection.CreateCommand();
        command.CommandText = sql;
        var project = command.CreateParameter();
        project.ParameterName = "pid";
        project.Value = projectId;
        command.Parameters.Add(project);
        var window = command.CreateParameter();
        window.ParameterName = "days";
        window.Value = (uint)days;
        command.Parameters.Add(window);
        return command;
    }
}
