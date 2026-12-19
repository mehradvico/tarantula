using Tarantula.Application.Abstractions;
using Tarantula.Application.Common;

namespace Tarantula.Application.Journeys;

public sealed record GetJourneyQuery(string ReadKey, int Hours, string? StartPage = null);

public sealed record JourneyReport(
    DateTimeOffset From, DateTimeOffset Until, int Sessions, int ErrorSessions, int OtherEntries,
    IReadOnlyList<JourneyStep> Entries, string? StartPage = null);

public sealed record JourneyError(string Name, int Sessions);
public sealed record JourneyInteraction(string Name, int Sessions);

public sealed record JourneyStep(
    string Page, int Sessions, int Continued, int Exited, int Pending, int ErrorSessions,
    int OtherNext, IReadOnlyList<JourneyError> Errors, IReadOnlyList<JourneyStep> Next,
    IReadOnlyList<JourneyInteraction> Interactions);

public sealed class GetJourneyHandler(
    IProjectRegistry projects, IJourneyEventReader events, TimeProvider clock)
    : IQueryHandler<GetJourneyQuery, JourneyReport>
{
    public const int EventLimit = 200_000;

    public async Task<Result<JourneyReport>> HandleAsync(GetJourneyQuery query, CancellationToken cancellationToken)
    {
        var project = await projects.FindByReadKeyAsync(query.ReadKey, cancellationToken);
        if (project is null)
        {
            return Result<JourneyReport>.Failure(ErrorKind.Unauthorized, "unknown_read_key", "Unknown read key.");
        }

        if (query.Hours is < 1 or > 30 * 24)
        {
            return Result<JourneyReport>.Failure(ErrorKind.Validation, "invalid_hours", "Hours must be between 1 and 720.");
        }
        if (query.StartPage is { } page && !JourneyAnalysis.ValidPageFilter(page))
            return Result<JourneyReport>.Failure(ErrorKind.Validation, "invalid_start_page", "Select a normalized page path.");

        var until = clock.GetUtcNow();
        var from = until.AddHours(-query.Hours);
        var analysis = new JourneyAnalysis(until, query.StartPage);
        var count = 0;
        await foreach (var row in events.ReadFlowAsync(project.Id, from, until, EventLimit + 1, cancellationToken))
        {
            if (++count > EventLimit)
            {
                return Result<JourneyReport>.Failure(ErrorKind.TooLarge, "journey_event_limit", "Choose a shorter period.");
            }

            analysis.Add(row);
        }

        return Result<JourneyReport>.Success(analysis.Complete(from));
    }
}
