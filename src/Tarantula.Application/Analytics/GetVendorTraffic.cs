using System.Globalization;
using Tarantula.Application.Abstractions;
using Tarantula.Application.Common;

namespace Tarantula.Application.Analytics;

public sealed record GetVendorTrafficQuery(string ReadKey, int? Days, string Kind, string VendorId);
public sealed record VendorTrafficReport(int Days, string Kind, string VendorId, VendorTrafficData Traffic);

public sealed class GetVendorTrafficHandler(IProjectRegistry projects, IVendorTrafficReader reader,
    TimeProvider clock, IVendorEligibilityReader eligibility) : IQueryHandler<GetVendorTrafficQuery, VendorTrafficReport>
{
    public async Task<Result<VendorTrafficReport>> HandleAsync(GetVendorTrafficQuery query, CancellationToken cancellationToken)
    {
        var project = await projects.FindByReadKeyAsync(query.ReadKey, cancellationToken);
        if (project is null)
            return Result<VendorTrafficReport>.Failure(ErrorKind.Unauthorized, "unknown_read_key", "Unknown read key.");
        if (project.Id != "pastil")
            return Result<VendorTrafficReport>.Failure(ErrorKind.Forbidden, "project_not_supported", "This Vendor catalog belongs to Pastil.");
        var days = query.Days ?? 7;
        if (days is not (7 or 30))
            return Result<VendorTrafficReport>.Failure(ErrorKind.Validation, "invalid_days", "days must be 7 or 30.");
        if (!long.TryParse(query.VendorId, NumberStyles.None, CultureInfo.InvariantCulture, out var id) || id <= 0)
            return Result<VendorTrafficReport>.Failure(ErrorKind.Validation, "invalid_vendor_id", "A positive Vendor id is required.");
        var kind = query.Kind.ToLowerInvariant();
        var prefix = kind switch { "store" => "/store/petshop/", "clinic" => "/clinic/center-",
            "groomer" => "/groomer/groomer-", "coach" => "/coach/center-",
            "school" => "/school/school-", "pansion" => "/pansion/pansion-", _ => null };
        if (prefix is null)
            return Result<VendorTrafficReport>.Failure(ErrorKind.Validation, "invalid_kind", "Unknown Vendor kind.");
        var allowed = await eligibility.GetEligibilityAsync(kind, id, cancellationToken);
        if (!allowed.Available) return Result<VendorTrafficReport>.Failure(ErrorKind.Unavailable, "business_not_connected", "Vendor eligibility is unavailable.");
        if (!allowed.Eligible) return Result<VendorTrafficReport>.Failure(ErrorKind.Forbidden, "vendor_not_eligible", "Only active, identity-approved Vendors are reportable.");
        var vendorId = id.ToString(CultureInfo.InvariantCulture);
        // The numeric boundary prevents id 12 from matching 123. Keep subpages belonging to this public venue.
        var pattern = $"^{prefix}{vendorId}(-[^/]*)?(/.*)?$";
        var data = await reader.GetAsync(project.Id, days, $"{kind}:{vendorId}", pattern, cancellationToken);
        var byDay = data.Daily.ToDictionary(row => row.Day);
        var today = TimeZoneInfo.ConvertTime(clock.GetUtcNow(), TimeZoneInfo.FindSystemTimeZoneById("Asia/Tehran")).Date;
        var daily = Enumerable.Range(0, days + 1).Select(offset => today.AddDays(offset - days).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture))
            .Select(day => byDay.GetValueOrDefault(day) ?? new VendorTrafficDay(day, 0, 0, 0)).ToList();
        return Result<VendorTrafficReport>.Success(new(days, kind, vendorId, data with { Daily = daily }));
    }
}
