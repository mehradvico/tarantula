using System.Globalization;
using Tarantula.Application.Abstractions;
using Tarantula.Application.Common;

namespace Tarantula.Application.Business;

public sealed record GetBusinessHistoryQuery(string ReadKey, string? Dataset, string? From = null,
    string? To = null, string? UserId = null, string? After = null, string? Take = null);
public sealed record BusinessHistoryQuery(string Dataset, string? From, string? To, string? UserId, string? After, int Take);
public sealed record BusinessHistoryFilter(string Dataset, DateTimeOffset? FromUtc, DateTimeOffset? ToUtcExclusive,
    long? UserId, string? After, int Take);
public sealed record BusinessHistoryRow(string Id, string? UserKey, DateTimeOffset? CreatedAt, DateTimeOffset? PaidAt,
    string? Kind, string? VendorId, string? TargetId, string Status, bool? IsPaid, decimal? Amount, string Evidence);
public sealed record BusinessHistoryData(long Total, long PaidCount, long AppliedCount, long LegacyCount,
    long UnknownAmountCount, DateTimeOffset? OldestAt, DateTimeOffset? NewestAt,
    IReadOnlyList<BusinessHistoryRow> Rows, string? NextCursor);
public sealed record BusinessHistoryReport(BusinessHistoryQuery Query, long Total, long PaidCount, long AppliedCount,
    long LegacyCount, long UnknownAmountCount, DateTimeOffset? OldestAt, DateTimeOffset? NewestAt,
    IReadOnlyList<BusinessHistoryRow> Rows, string? NextCursor, DateTimeOffset GeneratedAt, string Currency, string TimeZone);

public sealed class GetBusinessHistoryHandler(IProjectRegistry projects, IBusinessHistoryReader reader, TimeProvider time)
    : IQueryHandler<GetBusinessHistoryQuery, BusinessHistoryReport>
{
    public async Task<Result<BusinessHistoryReport>> HandleAsync(GetBusinessHistoryQuery query, CancellationToken ct)
    {
        var project = await projects.FindByReadKeyAsync(query.ReadKey, ct);
        if (project is null) return Fail(ErrorKind.Unauthorized, "unknown_read_key", "Unknown read key.");
        if (project.Id != "pastil") return Fail(ErrorKind.Forbidden, "project_not_connected", "Business history is unavailable for this project.");
        if (query.Dataset is not ("users" or "orders" or "bookings" or "payments"))
            return Fail(ErrorKind.Validation, "invalid_dataset", "dataset must be users, orders, bookings or payments.");
        DateTimeOffset? start = null, end = null;
        if (query.From is not null || query.To is not null)
        {
            if (!DateOnly.TryParseExact(query.From, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var from)
                || !DateOnly.TryParseExact(query.To, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var to)
                || to < from || to == DateOnly.MaxValue || from == DateOnly.MinValue)
                return Fail(ErrorKind.Validation, "invalid_date_range", "from/to must be paired inclusive ISO dates.");
            var zone = TimeZoneInfo.FindSystemTimeZoneById("Asia/Tehran");
            start = new DateTimeOffset(TimeZoneInfo.ConvertTimeToUtc(from.ToDateTime(TimeOnly.MinValue), zone));
            end = new DateTimeOffset(TimeZoneInfo.ConvertTimeToUtc(to.AddDays(1).ToDateTime(TimeOnly.MinValue), zone));
        }
        long? userId = null;
        if (query.UserId is not null)
        {
            if (!long.TryParse(query.UserId, NumberStyles.None, CultureInfo.InvariantCulture, out var parsed) || parsed <= 0)
                return Fail(ErrorKind.Validation, "invalid_user_id", "userId must be a positive integer.");
            userId = parsed;
        }
        if (query.After is not null && (query.After.Length is < 1 or > 160 || query.After.Any(c => c < 32 || c > 126)))
            return Fail(ErrorKind.Validation, "invalid_cursor", "after must be a business record key of at most 160 ASCII characters.");
        var take = 100;
        if (query.Take is not null && (!int.TryParse(query.Take, NumberStyles.None, CultureInfo.InvariantCulture, out take) || take is < 1 or > 250))
            return Fail(ErrorKind.Validation, "invalid_take", "take must be between 1 and 250.");
        var result = await reader.GetAsync(project.Id, new(query.Dataset, start, end, userId, query.After, take), ct);
        if (result.Error is { } error) return Result<BusinessHistoryReport>.Failure(error);
        var data = result.Value!;
        return Result<BusinessHistoryReport>.Success(new(new(query.Dataset, query.From, query.To,
            userId?.ToString(CultureInfo.InvariantCulture), query.After, take), data.Total, data.PaidCount,
            data.AppliedCount, data.LegacyCount, data.UnknownAmountCount, data.OldestAt, data.NewestAt,
            data.Rows, data.NextCursor, time.GetUtcNow(), "IRT", "Asia/Tehran"));
    }

    private static Result<BusinessHistoryReport> Fail(ErrorKind kind, string code, string message) =>
        Result<BusinessHistoryReport>.Failure(kind, code, message);
}
