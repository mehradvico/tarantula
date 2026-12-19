namespace Tarantula.Application.Abstractions;

public sealed record GoalDay(string Day, long Conversions, long ConvertingSessions);
public sealed record GoalData(long Sessions, long Conversions, long ConvertingSessions, IReadOnlyList<GoalDay> Daily);

public interface IGoalReader
{
    Task<GoalData> GetAsync(string projectId, int days, string eventName, CancellationToken cancellationToken);
}
