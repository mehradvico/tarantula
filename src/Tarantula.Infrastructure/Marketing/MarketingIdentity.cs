using System.Security.Cryptography;
using System.Text;
namespace Tarantula.Infrastructure.Marketing;
/// <summary>Domain-separated, project-isolated pseudonyms; no raw account identifiers leave the adapter.</summary>
public static class MarketingIdentity
{
    /// <summary>Attach only an unambiguous explicitly observed full-consent account, with the finance key domain.</summary>
    public static string? SessionUserKey(string secret, string projectId, ulong distinctFullConsentUsers, string? observedUserId) =>
        distinctFullConsentUsers == 1 ? Hash(secret, projectId, "user", observedUserId) : null;

    public static string? Hash(string secret, string projectId, string kind, string? value)
    {
        if (string.IsNullOrEmpty(value)) return null;
        ArgumentException.ThrowIfNullOrWhiteSpace(secret);
        return Convert.ToHexString(HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret),
            Encoding.UTF8.GetBytes(projectId + "\0" + kind + "\0" + value))).ToLowerInvariant();
    }
}
