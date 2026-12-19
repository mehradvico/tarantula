using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Tarantula.Infrastructure.ClickHouse;
using Tarantula.Infrastructure.Marketing;
using Tarantula.Infrastructure.Pastil;
using Tarantula.Infrastructure.Projects;
namespace Tarantula.Infrastructure.Tests;
public sealed class MarketingPrivacyTests
{
    [Fact] public void Identity_is_stable_without_exposing_or_reusing_account_ids()
    {
        var first=MarketingIdentity.Hash("private-read-key","pastil","user","123");
        Assert.Equal(first,MarketingIdentity.Hash("private-read-key","pastil","user","123"));
        Assert.Equal(64,first!.Length);Assert.NotEqual("123",first);
        Assert.NotEqual(first,MarketingIdentity.Hash("private-read-key","another-project","user","123"));
        Assert.NotEqual(first,MarketingIdentity.Hash("private-read-key","pastil","session","123"));
        Assert.NotEqual(first,MarketingIdentity.Hash("rotated-read-key","pastil","user","123"));
        Assert.Null(MarketingIdentity.Hash("private-read-key","pastil","user",null));
    }
    [Theory]
    [InlineData(0)]
    [InlineData(2)]
    [InlineData(10)]
    public void Absent_or_shared_account_sessions_never_join_finance(int distinctAccounts)
    {
        Assert.Null(MarketingIdentity.SessionUserKey("private-read-key","pastil",(ulong)distinctAccounts,"123"));
    }
    [Fact] public void One_observed_full_consent_account_uses_the_exact_finance_identity_domain()
    {
        Assert.Equal(MarketingIdentity.Hash("private-read-key","pastil","user","123"),
            MarketingIdentity.SessionUserKey("private-read-key","pastil",1,"123"));
        Assert.Null(MarketingIdentity.SessionUserKey("private-read-key","pastil",1,null));
    }
    private sealed class NoNetwork : IHttpClientFactory
    { public HttpClient CreateClient(string name)=>throw new InvalidOperationException("No network should be requested."); }
    [Fact] public async Task Missing_project_secret_fails_closed_without_any_source_access()
    {
        var reader=new MarketingAnalyticsReader(new NoNetwork(),Options.Create(new ClickHouseOptions()),
            Options.Create(new PastilOptions()),Options.Create(new ProjectsOptions()),NullLogger<MarketingAnalyticsReader>.Instance);
        var result=await reader.GetAsync("unregistered",DateTimeOffset.UtcNow.AddDays(-1),DateTimeOffset.UtcNow,default);
        Assert.Empty(result.Conversions);Assert.Empty(result.Events);Assert.Empty(result.Sessions);
        Assert.Equal(3,result.Sources.Count);Assert.All(result.Sources,s=>{Assert.False(s.Available);Assert.Equal("identity_key_unavailable",s.Error);});
    }
}
