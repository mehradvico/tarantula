using ClickHouse.Client.ADO;
using Microsoft.Extensions.Options;
using Tarantula.Application.Abstractions;

namespace Tarantula.Infrastructure.ClickHouse;

internal sealed class ClickHouseProductActivityReader(IHttpClientFactory http, IOptions<ClickHouseOptions> options) : IProductActivityReader
{
    public async Task<IReadOnlyList<ProductActivity>> GetAsync(string projectId, int days, CancellationToken cancellationToken)
    {
        using var connection = new ClickHouseConnection(options.Value.ConnectionString, http.CreateClient(ClickHouseEventStore.HttpClientName));
        await connection.OpenAsync(cancellationToken);
        using var command = connection.CreateCommand();
        command.CommandText = $$"""
            SELECT reference_id, reference_kind, countIf(name = 'view_item'), countIf(name = 'add_to_cart'),
                   sumIf(quantity, name = 'add_to_cart'), countIf(name = 'purchase'), sumIf(quantity, name = 'purchase'), vendor
            FROM (
                SELECT name, JSONExtractString(item, 'item_id') AS reference_id,
                       if(JSONExtractString(item, 'item_type') IN ('product', 'product_item'), JSONExtractString(item, 'item_type'),
                          if(name = 'add_to_cart', 'product_item', 'product')) AS reference_kind,
                       greatest(0, JSONExtractInt(item, 'quantity')) AS quantity, JSONExtractString(item,'vendor_id') AS vendor
                FROM {{ClickHouseSchema.EventsTable(options.Value)}}
                ARRAY JOIN JSONExtractArrayRaw(properties, 'items') AS item
                WHERE project_id = {pid:String} AND received_at >= now64(3) - toIntervalDay({days:UInt32})
                  AND name IN ('view_item', 'add_to_cart', 'purchase')
            )
            WHERE reference_id != ''
            GROUP BY reference_id, reference_kind, vendor
            """;
        var pid = command.CreateParameter(); pid.ParameterName = "pid"; pid.Value = projectId; command.Parameters.Add(pid);
        var window = command.CreateParameter(); window.ParameterName = "days"; window.Value = (uint)days; command.Parameters.Add(window);
        var result = new List<ProductActivity>();
        using var rows = await command.ExecuteReaderAsync(cancellationToken);
        while (await rows.ReadAsync(cancellationToken))
            result.Add(new(rows.GetString(0), rows.GetString(1), Convert.ToInt64(rows.GetValue(2)), Convert.ToInt64(rows.GetValue(3)),
                Convert.ToInt64(rows.GetValue(4)), Convert.ToInt64(rows.GetValue(5)), Convert.ToInt64(rows.GetValue(6)), rows.GetString(7)));
        return result;
    }
}
