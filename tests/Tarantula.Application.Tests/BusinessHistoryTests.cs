using Tarantula.Application.Abstractions;
using Tarantula.Application.Business;
using Tarantula.Application.Common;

namespace Tarantula.Application.Tests;

public sealed class BusinessHistoryTests
{
    private sealed class Registry : IProjectRegistry
    {
        public Task<ProjectInfo?> FindByReadKeyAsync(string key, CancellationToken ct) =>
            Task.FromResult<ProjectInfo?>(key switch { "read" => new("pastil", "P", []), "other" => new("other", "O", []), _ => null });
        public Task<ProjectInfo?> FindByWriteKeyAsync(string key, CancellationToken ct) => Task.FromResult<ProjectInfo?>(null);
    }
    private sealed class Reader : IBusinessHistoryReader
    {
        public int Calls;
        public string? Project;
        public BusinessHistoryFilter? Filter;
        public Result<BusinessHistoryData> Data = Result<BusinessHistoryData>.Success(new(7, 3, 1, 2, 4, null, null, [], "12"));
        public Task<Result<BusinessHistoryData>> GetAsync(string project, BusinessHistoryFilter filter, CancellationToken ct)
        { Calls++; Project = project; Filter = filter; return Task.FromResult(Data); }
    }
    private static GetBusinessHistoryHandler Handler(Reader reader) => new(new Registry(), reader, TimeProvider.System);

    [Theory]
    [InlineData("write", ErrorKind.Unauthorized)]
    [InlineData("other", ErrorKind.Forbidden)]
    public async Task Authorization_precedes_validation_and_data_access(string key, ErrorKind error)
    {
        var reader = new Reader();
        var result = await Handler(reader).HandleAsync(new(key, "invalid", "bad"), default);
        Assert.Equal(error, result.Error!.Kind); Assert.Equal(0, reader.Calls);
    }
    [Fact]
    public async Task Default_is_all_retained_history_and_totals_are_preserved_independently_of_cursor()
    {
        var reader = new Reader();
        var result = await Handler(reader).HandleAsync(new("read", "payments", After: "10"), default);
        Assert.True(result.IsSuccess); Assert.Equal("pastil", reader.Project);
        Assert.Null(reader.Filter!.FromUtc); Assert.Null(reader.Filter.ToUtcExclusive);
        Assert.Equal(100, reader.Filter.Take); Assert.Equal("10", reader.Filter.After);
        Assert.Equal(7, result.Value!.Total); Assert.Equal(2, result.Value.LegacyCount);
        Assert.Null(result.Value.Query.From); Assert.Null(result.Value.Query.UserId);
        Assert.Equal("IRT", result.Value.Currency); Assert.Equal("Asia/Tehran", result.Value.TimeZone);
    }
    [Fact]
    public async Task Multiple_years_are_allowed_and_dates_are_inclusive_Tehran_days()
    {
        var reader = new Reader();
        var result = await Handler(reader).HandleAsync(new("read", "orders", "2020-01-01", "2026-11-25", "00042", Take: "250"), default);
        Assert.True(result.IsSuccess); Assert.Equal(42, reader.Filter!.UserId);
        Assert.Equal("42", result.Value!.Query.UserId);
        Assert.Equal(DateTimeOffset.Parse("2019-12-31T20:30:00Z"), reader.Filter.FromUtc);
        Assert.Equal(DateTimeOffset.Parse("2026-11-25T20:30:00Z"), reader.Filter.ToUtcExclusive);
    }
    [Theory]
    [InlineData(null, null, "")]
    [InlineData(null, null, "0")]
    [InlineData(null, null, "-1")]
    [InlineData(null, null, "9223372036854775808")]
    [InlineData("2026-11-01", null, null)]
    [InlineData("2026-11-02", "2026-11-01", null)]
    [InlineData("2026-02-30", "2026-03-01", null)]
    [InlineData("9999-12-31", "9999-12-31", null)]
    public async Task Invalid_filters_do_not_read_sources(string? from, string? to, string? userId)
    {
        var reader = new Reader();
        var result = await Handler(reader).HandleAsync(new("read", "users", from, to, userId), default);
        Assert.Equal(ErrorKind.Validation, result.Error!.Kind); Assert.Equal(0, reader.Calls);
    }
    [Theory]
    [InlineData("0", null)] [InlineData("251", null)] [InlineData("1.5", null)]
    [InlineData("1", "")] [InlineData("1", "bad\nkey")]
    public async Task Invalid_page_bounds_do_not_read_sources(string take, string? cursor)
    {
        var reader = new Reader();
        var result = await Handler(reader).HandleAsync(new("read", "bookings", After: cursor, Take: take), default);
        Assert.Equal(ErrorKind.Validation, result.Error!.Kind); Assert.Equal(0, reader.Calls);
    }
    [Fact]
    public async Task Unavailable_sources_remain_failure_instead_of_fabricated_empty_counts()
    {
        var reader = new Reader { Data = Result<BusinessHistoryData>.Failure(ErrorKind.Unavailable, "history_view_unavailable", "Unavailable.") };
        var result = await Handler(reader).HandleAsync(new("read", "users"), default);
        Assert.Equal("history_view_unavailable", result.Error!.Code); Assert.Null(result.Value);
    }
}
