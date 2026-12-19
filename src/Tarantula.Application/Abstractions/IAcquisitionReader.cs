namespace Tarantula.Application.Abstractions;

public sealed record AcquisitionChannel(
    string Source,
    string Medium,
    string Campaign,
    string Kind,
    long Sessions,
    long Users);

public interface IAcquisitionReader
{
    Task<IReadOnlyList<AcquisitionChannel>> GetAsync(string projectId, int days, CancellationToken cancellationToken);
}
