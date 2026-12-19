using Tarantula.Application.Abstractions;
using Tarantula.Application.Common;
using Tarantula.Domain.Events;

namespace Tarantula.Application.Journeys;

public sealed record GetExperimentResultsQuery(
    string ReadKey, string Key, long Version, string Goal, string[] Variants,
    DateTimeOffset PublishedAt, DateTimeOffset? EndsAt, int WindowHours);
public sealed record VariantResult(string Key, int Exposed = 0, int Eligible = 0, int Conversions = 0);
public sealed record ExperimentResults(DateTimeOffset From, DateTimeOffset Until, int Conflicts, IReadOnlyList<VariantResult> Variants);

public sealed class GetExperimentResultsHandler(IProjectRegistry projects, IJourneyEventReader events, TimeProvider clock)
    : IQueryHandler<GetExperimentResultsQuery, ExperimentResults>
{
    public async Task<Result<ExperimentResults>> HandleAsync(GetExperimentResultsQuery query, CancellationToken cancellationToken)
    {
        var project = await projects.FindByReadKeyAsync(query.ReadKey, cancellationToken);
        if (project is null) return BehaviorReportLimits.Unauthorized<ExperimentResults>();
        var until = clock.GetUtcNow();
        if (query.Version is < 1 or > 9_007_199_254_740_991L || query.WindowHours is < 1 or > 168
            || query.PublishedAt > until || !SafeKey(query.Key) || !EventName.TryCreate(query.Goal, out _)
            || query.Goal is "experiment_exposure" or "$heartbeat" or "$page_engagement" or "in_app_impression" or "in_app_click" or "in_app_dismiss"
            || query.Variants.Length is < 2 or > 4 || query.Variants.Any(variant => !SafeKey(variant))
            || query.Variants.Distinct(StringComparer.Ordinal).Count() != query.Variants.Length)
            return Result<ExperimentResults>.Failure(ErrorKind.Validation, "invalid_experiment", "Choose a valid experiment and measurement window.");

        var from = query.PublishedAt > until.AddDays(-30) ? query.PublishedAt : until.AddDays(-30);
        var window = TimeSpan.FromHours(query.WindowHours);
        var variants = query.Variants.ToDictionary(key => key, key => new VariantResult(key), StringComparer.Ordinal);
        var subjects = new Dictionary<string, Subject>(StringComparer.Ordinal);
        var filter = new ExperimentEventFilter(query.Key, query.Version, query.Goal);
        var rows = 0;
        await foreach (var row in events.ReadAsync(project.Id, from, until, BehaviorReportLimits.Limit + 1, cancellationToken, experiment: filter))
        {
            if (++rows > BehaviorReportLimits.Limit) return BehaviorReportLimits.TooLarge<ExperimentResults>();
            if (string.IsNullOrEmpty(row.AnonymousId)) continue;
            var exposure = row.Name == "experiment_exposure" && row.ExperimentVariant is { } variant && variants.ContainsKey(variant)
                && (query.EndsAt is null || row.OccurredAt < query.EndsAt);
            if (!exposure && row.Name != query.Goal) continue;
            if (!subjects.TryGetValue(row.AnonymousId, out var subject))
            {
                subject = new Subject();
                subjects.Add(row.AnonymousId, subject);
            }
            if (exposure)
            {
                subject.Conflicted |= subject.Variant is not null && subject.Variant != row.ExperimentVariant;
                if (subject.Variant is null || row.OccurredAt < subject.Exposure)
                {
                    subject.Exposure = row.OccurredAt;
                    subject.Variant = row.ExperimentVariant;
                }
            }
            else subject.Goals.Add(row.OccurredAt);
        }

        var conflicts = 0;
        foreach (var subject in subjects.Values)
        {
            if (subject.Variant is not { } variant) continue;
            if (subject.Conflicted)
            {
                conflicts++;
                continue;
            }
            var count = variants[variant];
            var eligible = subject.Exposure <= until - window;
            var converted = eligible && subject.Goals.Any(goal => goal >= subject.Exposure && goal <= subject.Exposure + window);
            variants[variant] = count with
            {
                Exposed = count.Exposed + 1, Eligible = count.Eligible + (eligible ? 1 : 0),
                Conversions = count.Conversions + (converted ? 1 : 0)
            };
        }
        return Result<ExperimentResults>.Success(new ExperimentResults(from, until, conflicts, query.Variants.Select(key => variants[key]).ToArray()));
    }

    private static bool SafeKey(string key) => !key.Contains(':') && !key.StartsWith('$') && EventName.TryCreate(key, out _);

    private sealed class Subject
    {
        public string? Variant { get; set; }
        public DateTimeOffset Exposure { get; set; }
        public bool Conflicted { get; set; }
        public List<DateTimeOffset> Goals { get; } = [];
    }
}
