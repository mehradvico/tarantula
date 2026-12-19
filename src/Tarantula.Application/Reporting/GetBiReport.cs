using Tarantula.Application.Abstractions;
using Tarantula.Application.Common;

namespace Tarantula.Application.Reporting;

public sealed record GetBiCatalogQuery(string ReadKey);
public sealed class GetBiCatalogHandler(IProjectRegistry projects):IQueryHandler<GetBiCatalogQuery,BiCatalog>
{
    public async Task<Result<BiCatalog>> HandleAsync(GetBiCatalogQuery query,CancellationToken ct)
    {
        var project=await projects.FindByReadKeyAsync(query.ReadKey,ct);
        return project is null?Result<BiCatalog>.Failure(ErrorKind.Unauthorized,"unknown_read_key","Unknown read key.")
            :Result<BiCatalog>.Success(BiCatalogDefinitions.ForProject(project.Id));
    }
}
public sealed record GetBiReportQuery(string ReadKey,BiQuerySpec? Spec);
public sealed class GetBiReportHandler(IProjectRegistry projects,IBiReportReader reader,TimeProvider clock):IQueryHandler<GetBiReportQuery,BiReport>
{
    public async Task<Result<BiReport>> HandleAsync(GetBiReportQuery query,CancellationToken ct)
    {
        var project=await projects.FindByReadKeyAsync(query.ReadKey,ct);
        if(project is null)return Result<BiReport>.Failure(ErrorKind.Unauthorized,"unknown_read_key","Unknown read key.");
        if(BiQueryRules.Validate(query.Spec) is {} invalid)return Result<BiReport>.Failure(ErrorKind.Validation,invalid,"Invalid source, fields, filters, sort or query limits.");
        var spec=BiQueryRules.Normalize(query.Spec!);var source=BiCatalogDefinitions.Find(spec.Dataset)!;
        if(source.PastilOnly&&project.Id!="pastil")return Result<BiReport>.Failure(ErrorKind.Forbidden,"project_not_supported","This business source belongs to Pastil.");
        var at=clock.GetUtcNow();var data=await reader.ReadAsync(project.Id,spec,at,ct);
        if(!data.Available)return Result<BiReport>.Failure(ErrorKind.Unavailable,"report_source_unavailable","The report source is unavailable.");
        var columns=spec.Dimensions!.Select(id=>source.Dimensions.Single(field=>field.Id==id))
            .Concat(spec.Measures!.Select(id=>source.Measures.Single(field=>field.Id==id))).ToArray();
        return Result<BiReport>.Success(new(spec,columns,data.Rows,data.Truncated,at));
    }
}
