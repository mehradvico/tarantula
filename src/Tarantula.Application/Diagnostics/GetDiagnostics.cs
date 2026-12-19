using Tarantula.Application.Abstractions;
using Tarantula.Application.Common;
namespace Tarantula.Application.Diagnostics;
public sealed record GetDiagnosticsQuery(string ReadKey,DiagnosticSpec? Spec);
public sealed class GetDiagnosticsHandler(IProjectRegistry projects,IDiagnosticsReader reader,TimeProvider clock):IQueryHandler<GetDiagnosticsQuery,DiagnosticsReport>
{
    public async Task<Result<DiagnosticsReport>> HandleAsync(GetDiagnosticsQuery query,CancellationToken ct)
    {
        var project=await projects.FindByReadKeyAsync(query.ReadKey,ct);
        if(project is null)return Result<DiagnosticsReport>.Failure(ErrorKind.Unauthorized,"unknown_read_key","Unknown read key.");
        if(!DiagnosticRules.Valid(query.Spec))return Result<DiagnosticsReport>.Failure(ErrorKind.Validation,"invalid_diagnostics_query","Invalid diagnostic kind, range or version.");
        var at=clock.GetUtcNow();var spec=query.Spec!;var data=await reader.ReadAsync(project.Id,spec,at,ct);
        if(!data.Available)return Result<DiagnosticsReport>.Failure(ErrorKind.Unavailable,"diagnostics_source_unavailable","Diagnostic data is unavailable.");
        return Result<DiagnosticsReport>.Success(new(spec.Kind,spec.Days,spec.Version,data.Events,data.Users,data.Errors,data.Metrics,data.Truncated,at));
    }
}
