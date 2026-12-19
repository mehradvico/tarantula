using Tarantula.Application.Abstractions;
using Tarantula.Application.Common;
using Tarantula.Domain.Events;

namespace Tarantula.Application.Journeys;

public sealed record GetFunnelQuery(string ReadKey, int Hours, int Minutes, string[]? Stages);
public sealed record FunnelReport(DateTimeOffset From, DateTimeOffset Until, int Minutes, IReadOnlyList<AnalyticsCount> Stages);

public sealed class GetFunnelHandler(IProjectRegistry projects, IJourneyEventReader events, TimeProvider clock)
    : IQueryHandler<GetFunnelQuery, FunnelReport>
{
    public async Task<Result<FunnelReport>> HandleAsync(GetFunnelQuery query, CancellationToken cancellationToken)
    {
        var project = await projects.FindByReadKeyAsync(query.ReadKey, cancellationToken);
        if (project is null) return BehaviorReportLimits.Unauthorized<FunnelReport>();
        var stages = query.Stages ?? CommerceEvents.PurchaseStages;
        if (query.Hours is < 1 or > 720 || query.Minutes is < 1 or > 1440 || stages.Length is < 2 or > 8
            || stages.Any(stage => !EventName.TryCreate(stage, out _)))
            return Result<FunnelReport>.Failure(ErrorKind.Validation, "invalid_funnel", "Choose two to eight events and a valid time window.");

        stages = stages.Select(CommerceEvents.CanonicalName).ToArray();
        var until = clock.GetUtcNow();
        var from = until.AddHours(-query.Hours);
        var window = TimeSpan.FromMinutes(query.Minutes);
        var counts = new int[stages.Length];
        var latestStart = new DateTimeOffset?[stages.Length];
        var currentTimestampStarts = new DateTimeOffset?[stages.Length];
        (string SessionId, string AnonymousId)? session = null;
        DateTimeOffset? timestamp = null;
        var rows = 0;

        await foreach (var row in events.ReadAsync(project.Id, from, until, BehaviorReportLimits.Limit + 1, cancellationToken))
        {
            if (++rows > BehaviorReportLimits.Limit) return BehaviorReportLimits.TooLarge<FunnelReport>();
            var name = CommerceEvents.CanonicalName(row.Name);
            if (!stages.Contains(name, StringComparer.Ordinal)) continue;

            var key = (row.SessionId, row.AnonymousId);
            if (session != key)
            {
                FinishSession();
                session = key;
                timestamp = null;
            }
            if (row.OccurredAt != timestamp)
            {
                CommitTimestamp();
                timestamp = row.OccurredAt;
            }

            for (var stage = 0; stage < stages.Length; stage++)
            {
                if (stages[stage] != name) continue;
                var start = stage == 0 ? row.OccurredAt : latestStart[stage - 1];
                if (start is { } first && row.OccurredAt - first <= window) currentTimestampStarts[stage] = first;
            }
        }

        FinishSession();
        return Result<FunnelReport>.Success(new FunnelReport(from, until, query.Minutes,
            stages.Select((stage, index) => new AnalyticsCount(stage, counts[index])).ToArray()));

        void CommitTimestamp()
        {
            for (var stage = 0; stage < stages.Length; stage++)
            {
                // Later first events can complete a funnel that timed out on an earlier attempt.
                if (currentTimestampStarts[stage] is { } first && (latestStart[stage] is null || first > latestStart[stage]))
                    latestStart[stage] = first;
            }
            Array.Clear(currentTimestampStarts);
        }

        void FinishSession()
        {
            CommitTimestamp();
            for (var stage = 0; stage < stages.Length; stage++) if (latestStart[stage] is not null) counts[stage]++;
            Array.Clear(latestStart);
        }
    }
}
