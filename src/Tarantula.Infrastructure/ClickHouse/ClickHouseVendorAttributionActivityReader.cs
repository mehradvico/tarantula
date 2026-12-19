using ClickHouse.Client.ADO;
using Microsoft.Extensions.Options;
using Tarantula.Application.Abstractions;

namespace Tarantula.Infrastructure.ClickHouse;

internal sealed class ClickHouseVendorAttributionActivityReader(IHttpClientFactory http, IOptions<ClickHouseOptions> options) : IVendorAttributionActivityReader
{
    public async Task<IReadOnlyList<VendorProductActivity>> GetAsync(string project, int days, string vendorId, CancellationToken ct)
    {
        using var connection = new ClickHouseConnection(options.Value.ConnectionString, http.CreateClient(ClickHouseEventStore.HttpClientName));
        await connection.OpenAsync(ct);
        using var command = connection.CreateCommand();
        command.CommandText = $$"""
            SELECT reference_id, reference_kind, vendor, countIf(name = 'view_item_list'), countIf(name = 'view_item'),
                   countIf(name = 'add_to_cart'), sumIf(quantity, name = 'add_to_cart')
            FROM (
              SELECT name, JSONExtractString(item, 'item_id') AS reference_id,
                if(JSONExtractString(item, 'item_type') IN ('product', 'product_item'), JSONExtractString(item, 'item_type'),
                  if(name = 'add_to_cart', 'product_item', 'product')) AS reference_kind,
                JSONExtractString(item, 'vendor_id') AS vendor, JSONExtractInt(item, 'quantity') AS quantity
              FROM {{ClickHouseSchema.EventsTable(options.Value)}} ARRAY JOIN JSONExtractArrayRaw(properties, 'items') AS item
              WHERE project_id = {pid:String} AND received_at >= now64(3) - toIntervalDay({days:UInt32}) AND received_at <= now64(3)
                AND name IN ('view_item_list', 'view_item', 'add_to_cart')
            ) WHERE reference_id != '' AND quantity BETWEEN 1 AND 999
              AND (vendor = {vendor:String} OR (name = 'add_to_cart' AND vendor = ''))
            GROUP BY reference_id, reference_kind, vendor
            SETTINGS max_execution_time=20, max_memory_usage=134217728, max_threads=1
            """;
        foreach (var (key, value) in new (string, object)[] { ("pid", project), ("days", (uint)days), ("vendor", vendorId) })
        { var parameter = command.CreateParameter(); parameter.ParameterName = key; parameter.Value = value; command.Parameters.Add(parameter); }
        var result = new List<VendorProductActivity>();
        using var rows = await command.ExecuteReaderAsync(ct);
        while (await rows.ReadAsync(ct)) result.Add(new(rows.GetString(0), rows.GetString(1), rows.GetString(2),
            Convert.ToInt64(rows.GetValue(3)), Convert.ToInt64(rows.GetValue(4)), Convert.ToInt64(rows.GetValue(5)), Convert.ToInt64(rows.GetValue(6))));
        return result;
    }
}
