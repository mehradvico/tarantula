using Tarantula.Application.Reporting;
using Tarantula.Infrastructure.Pastil;
using Tarantula.Infrastructure.Reporting;
namespace Tarantula.Infrastructure.Tests;
public sealed class SqlSourcePolicyTests
{
    private const string Read="Server=approved;Database=metrics;User ID=reader;Password=fixture;Encrypt=true;TrustServerCertificate=true";
    [Fact]
    public void Custom_sources_need_explicit_server_schema_and_nonprivileged_sql_identity()
    {
        var options=new SqlBiOptions{AllowedSources=[new(){Project="a",Server="approved",Database="metrics",Schemas=["analytics"],Objects=["analytics.Orders","analytics.Items"]}]};
        Assert.True(SqlSourcePolicy.Resolve("a",new(Read,["analytics"]),options,new()).IsSuccess);
        foreach(var text in new[]{Read.Replace("Server=approved","Server=evil"),Read.Replace("Database=metrics","Database=other"),Read.Replace("Database=metrics","Database=METRICS"),Read+";Column Encryption Setting=Enabled",Read.Replace("User ID=reader","User ID=sa"),Read+";Failover Partner=evil",Read+";Integrated Security=true",Read+";AttachDbFilename=C:\fake.mdf"})Assert.False(SqlSourcePolicy.Resolve("a",new(text,["analytics"]),options,new()).IsSuccess);
        Assert.False(SqlSourcePolicy.Resolve("a",new(Read,["dbo"]),options,new()).IsSuccess);
        Assert.False(SqlSourcePolicy.Resolve("a",new(Read,["analytics"]),new(),new()).IsSuccess);
    }
    [Fact]
    public void Container_json_policy_is_bounded_and_malformed_policy_never_falls_back_to_older_approvals()
    {
        const string json="""[{"Project":"a","Server":"approved","Database":"metrics","Schemas":["analytics"],"Objects":["analytics.Orders"]}]""";
        var options=new SqlBiOptions{AllowedSourcesJson=json};
        Assert.True(SqlSourcePolicy.Resolve("a",new(Read,["analytics"]),options,new()).IsSuccess);
        foreach(var invalid in new[]{"null","{}","[null]","broken",new string(' ',65537)})
        {
            options.AllowedSources=[new(){Project="a",Server="approved",Database="metrics",Schemas=["analytics"],Objects=["analytics.Orders"]}];options.AllowedSourcesJson=invalid;
            Assert.False(SqlSourcePolicy.Resolve("a",new(Read,["analytics"]),options,new()).IsSuccess);
        }
    }
    [Fact]
    public void Builtin_pastil_is_project_private_and_cannot_expose_unfiltered_vendors()
    {
        var pastil=new PastilOptions{ConnectionString=Read};
        var result=SqlSourcePolicy.Resolve("pastil",null,new(),pastil);Assert.True(result.IsSuccess);
        Assert.Equal(new[]{"tarantula"},result.Value!.Schemas);Assert.DoesNotContain("tarantula.Vendors",result.Value.Tables!);Assert.Contains("tarantula.AnalyticsEligibleVendors",result.Value.Tables!);
        Assert.False(SqlSourcePolicy.Resolve("other",null,new(),pastil).IsSuccess);
    }
}
