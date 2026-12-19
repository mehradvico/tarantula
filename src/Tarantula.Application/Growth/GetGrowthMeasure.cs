using Tarantula.Application.Abstractions;
using Tarantula.Application.Common;
namespace Tarantula.Application.Growth;
public sealed record GetGrowthMeasureQuery(string ReadKey,GrowthMeasureSpec? Spec);
public sealed class GetGrowthMeasureHandler(IProjectRegistry projects,IGrowthMeasureReader reader,TimeProvider clock):IQueryHandler<GetGrowthMeasureQuery,GrowthMeasureReport>
{
    public async Task<Result<GrowthMeasureReport>> HandleAsync(GetGrowthMeasureQuery query,CancellationToken ct)
    {
        var project=await projects.FindByReadKeyAsync(query.ReadKey,ct);if(project is null)return Result<GrowthMeasureReport>.Failure(ErrorKind.Unauthorized,"unknown_read_key","Unknown read key.");
        var at=clock.GetUtcNow();if(!GrowthMeasureRules.Valid(query.Spec,at))return Result<GrowthMeasureReport>.Failure(ErrorKind.Validation,"invalid_growth_measure","Invalid growth report definition.");
        var data=await reader.ReadAsync(project.Id,query.Spec!,at,ct);if(!data.Available)return Result<GrowthMeasureReport>.Failure(ErrorKind.Unavailable,"growth_measure_unavailable","Growth measurements are unavailable.");
        return Result<GrowthMeasureReport>.Success(new(query.Spec!,data.Rows,at));
    }
}
