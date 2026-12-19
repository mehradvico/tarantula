namespace Tarantula.Application.Abstractions;
public sealed record VendorEligibility(bool Available, bool Eligible);
public interface IVendorEligibilityReader
{
    Task<VendorEligibility> GetEligibilityAsync(string kind, long vendorId, CancellationToken ct);
}
