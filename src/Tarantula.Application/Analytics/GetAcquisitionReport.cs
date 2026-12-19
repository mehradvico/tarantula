using Tarantula.Application.Abstractions;
using Tarantula.Application.Common;

namespace Tarantula.Application.Analytics;

public sealed record GetAcquisitionReportQuery(string ReadKey, int? Days);

public sealed record AcquisitionReport(
    int Days,
    long Sessions,
    long CampaignSessions,
    long ReferralSessions,
    long DirectSessions,
    IReadOnlyList<AcquisitionChannel> Channels);

public sealed class GetAcquisitionReportHandler(
    IProjectRegistry projects,
    IAcquisitionReader reader) : IQueryHandler<GetAcquisitionReportQuery, AcquisitionReport>
{
    public async Task<Result<AcquisitionReport>> HandleAsync(GetAcquisitionReportQuery query, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(query);
        var project = await projects.FindByReadKeyAsync(query.ReadKey, cancellationToken);
        if (project is null)
            return Result<AcquisitionReport>.Failure(ErrorKind.Unauthorized, "unknown_read_key", "Unknown read key.");

        var days = query.Days ?? 7;
        if (days is not (7 or 30))
            return Result<AcquisitionReport>.Failure(ErrorKind.Validation, "invalid_days", "days must be 7 or 30.");

        var channels = await reader.GetAsync(project.Id, days, cancellationToken);
        return Result<AcquisitionReport>.Success(new AcquisitionReport(
            days,
            channels.Sum(item => item.Sessions),
            channels.Where(item => item.Kind == "campaign").Sum(item => item.Sessions),
            channels.Where(item => item.Kind == "referral").Sum(item => item.Sessions),
            channels.Where(item => item.Kind == "direct").Sum(item => item.Sessions),
            channels));
    }
}
