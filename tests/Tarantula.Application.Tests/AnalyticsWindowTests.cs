using Tarantula.Application.Abstractions;
using Tarantula.Application.Analytics;

namespace Tarantula.Application.Tests;

public sealed class AnalyticsWindowTests
{
    private sealed class Clock : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => new(2026, 11, 21, 12, 0, 0, TimeSpan.Zero);
    }

    private sealed class Registry : IProjectRegistry
    {
        public Task<ProjectInfo?> FindByWriteKeyAsync(string key, CancellationToken token) => Task.FromResult<ProjectInfo?>(null);
        public Task<ProjectInfo?> FindByReadKeyAsync(string key, CancellationToken token) =>
            Task.FromResult<ProjectInfo?>(new ProjectInfo("fixture", "Fixture", []));
    }

    private sealed class Events : IEventAnalyticsReader
    {
        public Task<EventAnalyticsData> GetAsync(string projectId, int days, string? page, CancellationToken token) =>
            Task.FromResult(new EventAnalyticsData(1, 1, 1, 1,
                [new AnalyticsDay("2026-11-14", 1, 1, 1, 1)], [], []));
    }

    private sealed class Goals : IGoalReader
    {
        public Task<GoalData> GetAsync(string projectId, int days, string eventName, CancellationToken token) =>
            Task.FromResult(new GoalData(1, 1, 1, [new GoalDay("2026-11-14", 1, 1)]));
    }

    [Fact]
    public async Task Rolling_seven_day_charts_include_the_first_partial_local_day()
    {
        var events = await new GetEventAnalyticsHandler(new Registry(), new Events(), new Clock())
            .HandleAsync(new GetEventAnalyticsQuery("read", 7, null), default);
        var goals = await new GetGoalReportHandler(new Registry(), new Goals(), new Clock())
            .HandleAsync(new GetGoalReportQuery("read", 7, "purchase"), default);

        Assert.Equal("2026-11-14", events.Value!.Daily.First().Day);
        Assert.Equal(1, events.Value.Daily.Sum(day => day.Events));
        Assert.Equal("2026-11-14", goals.Value!.Daily.First().Day);
        Assert.Equal(1, goals.Value.Daily.Sum(day => day.Conversions));
        Assert.Equal(8, events.Value.Daily.Count);
        Assert.Equal(8, goals.Value.Daily.Count);
        Assert.Equal("2026-11-21", goals.Value.Daily.Last().Day);
    }
}
