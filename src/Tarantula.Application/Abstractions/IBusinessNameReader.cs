namespace Tarantula.Application.Abstractions;

public sealed record BusinessNameReference(string Type, string Id, string? Kind = null, string? VendorId = null);
public sealed record BusinessNameEntry(string Type, string Id, string? Kind, string? VendorId, string? Name, string Status);
public sealed record BusinessNamesRequest(IReadOnlyList<BusinessNameReference> References);
public sealed record BusinessNamesReport(IReadOnlyList<BusinessNameEntry> Entries);

public interface IBusinessNameReader
{
    Task<BusinessNamesReport> ReadAsync(IReadOnlyList<BusinessNameReference> references, CancellationToken ct);
}

public static class BusinessNameRules
{
    public static int KindNumber(string? kind) => kind switch
    {
        "store" => 1, "clinic" => 2, "groomer" => 3, "coach" => 4, "pansion" => 5, "school" => 6, _ => 0
    };

    public static bool IsValid(BusinessNameReference? reference)
    {
        if (reference is null || reference.Type is not ("user" or "vendor" or "product" or "product_item" or "service" or "package" or "booking")) return false;
        if (!PositiveId(reference.Id) && !(reference.Type == "booking" && Guid.TryParseExact(reference.Id, "D", out _))) return false;
        if (reference.Kind is not null && KindNumber(reference.Kind) == 0) return false;
        if (reference.VendorId is not null && !PositiveId(reference.VendorId)) return false;
        if (reference.Type is "vendor" or "booking" or "service" or "package" && reference.Kind is null) return false;
        if (reference.Type is "service" or "package" && (reference.VendorId is null || reference.Kind == "store")) return false;
        if (reference.Type is "user" or "product" or "product_item" && reference.Kind is not null) return false;
        return reference.Type != "user" || reference.VendorId is null;
    }

    private static bool PositiveId(string? value) => value is { Length: > 0 and <= 19 }
        && value[0] != '0' && value.All(c => c is >= '0' and <= '9')
        && long.TryParse(value, out var number) && number > 0;
}
