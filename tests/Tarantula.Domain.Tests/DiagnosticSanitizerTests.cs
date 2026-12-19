using System.Text.Json;
using Tarantula.Domain.Events;
namespace Tarantula.Domain.Tests;
public sealed class DiagnosticSanitizerTests
{
    private static TrackedEvent Event(string name,string json,ConsentLevel consent=ConsentLevel.Full)
    {Assert.True(EventName.TryCreate(name,out var value));return new(){Id=Guid.NewGuid(),ProjectId="p",Name=value,AnonymousId="anon",SessionId="session",OccurredAt=DateTimeOffset.UnixEpoch,ReceivedAt=DateTimeOffset.UnixEpoch,Consent=consent,UserId="personal-user",VendorId="vendor",Url="https://app.test/private?token=SECRET",Referrer="https://ref.test/?email=user@test",UserAgent="personal-agent",PropertiesJson=json};}
    [Theory]
    [InlineData("/store/products/:id", "/store/products/:id")]
    [InlineData("/clinic/center-:id", "/clinic/center-:id")]
    [InlineData("/reserve/order-123", "unknown")]
    [InlineData("/payment?token=secret", "unknown")]
    [InlineData("https://app.test/payment", "unknown")]
    public void Diagnostic_route_is_an_explicit_public_template(string value,string expected)
        => Assert.Equal(expected,DiagnosticSanitizer.PageRoute(value));
    [Fact]
    public void Diagnostic_dimensions_never_restore_URL_identity_or_raw_agent()
    {
        var clean=DiagnosticSanitizer.Sanitize(Event("$error","""{"line":1,"column":2,"page_route":"/payment","device_class":"mobile"}"""))!;
        using var json=JsonDocument.Parse(clean.PropertiesJson);
        Assert.Equal("/payment",json.RootElement.GetProperty("page_route").GetString());
        Assert.Equal("mobile",json.RootElement.GetProperty("device_class").GetString());
        Assert.Null(clean.Url);Assert.Null(clean.Referrer);Assert.Null(clean.UserId);Assert.Null(clean.UserAgent);
        Assert.Equal("unknown",DiagnosticSanitizer.DeviceClass("Mozilla private agent"));
    }
    [Fact]
    public void Errors_store_only_structured_public_location_and_remove_personal_metadata()
    {
        var source=Event("$error","""{"error_type":"TypeError","script_path":"https://cdn.test/_nuxt/app.js?token=SECRET#x","line":12,"column":4,"app_version":"2.2.23","error_message":"user@example.test SECRET","stack":"secret stack","token":"SECRET"}""");
        var clean=DiagnosticSanitizer.Sanitize(source);Assert.NotNull(clean);
        using var json=JsonDocument.Parse(clean.PropertiesJson);Assert.Equal("/_nuxt/app.js",json.RootElement.GetProperty("script_path").GetString());Assert.Equal(12,json.RootElement.GetProperty("line").GetInt32());
        Assert.DoesNotContain("SECRET",clean.PropertiesJson);Assert.DoesNotContain("example.test",clean.PropertiesJson);Assert.Equal(5,json.RootElement.EnumerateObject().Count());
        Assert.Null(clean.UserId);Assert.Null(clean.VendorId);Assert.Null(clean.Url);Assert.Null(clean.Referrer);Assert.Null(clean.UserAgent);Assert.Equal("anon",clean.AnonymousId);Assert.Equal("personal-user",source.UserId);
    }
    [Theory]
    [InlineData("javascript:alert(1)")]
    [InlineData("file:///Users/alice/secret.js")]
    [InlineData("/users/alice@example.test/app.js")]
    [InlineData("/../secrets.js")]
    public void Unsafe_script_paths_and_private_release_text_are_not_retained(string path)
    {
        var clean=DiagnosticSanitizer.Sanitize(Event("$error",JsonSerializer.Serialize(new{error_type="PrivateError:user@example.test",script_path=path,line=0,column=0,app_version="user@example.test"})))!;
        using var json=JsonDocument.Parse(clean.PropertiesJson);Assert.Equal("unknown",json.RootElement.GetProperty("script_path").GetString());Assert.Equal("unknown",json.RootElement.GetProperty("app_version").GetString());Assert.Equal("Error",json.RootElement.GetProperty("error_type").GetString());Assert.DoesNotContain("example.test",clean.PropertiesJson);
    }
    [Theory]
    [InlineData("ttfb",12.5,"ms")]
    [InlineData("cls",0.12,"score")]
    public void Metrics_have_fixed_units_and_no_arbitrary_properties(string metric,double value,string unit)
    {
        var clean=DiagnosticSanitizer.Sanitize(Event("$performance",JsonSerializer.Serialize(new{metric,value,app_version="v2.0",request_url="https://api.test/token=SECRET"})))!;
        using var json=JsonDocument.Parse(clean.PropertiesJson);Assert.Equal(value,json.RootElement.GetProperty("value").GetDouble());Assert.Equal(unit,json.RootElement.GetProperty("unit").GetString());Assert.Equal(4,json.RootElement.EnumerateObject().Count());Assert.DoesNotContain("SECRET",clean.PropertiesJson);
    }
    [Theory]
    [InlineData("{\"metric\":\"ttfb\",\"value\":-1}")]
    [InlineData("{\"metric\":\"password\",\"value\":1}")]
    [InlineData("{\"metric\":\"cls\",\"value\":101}")]
    [InlineData("{\"metric\":\"ttfb\",\"value\":3600001}")]
    [InlineData("{\"metric\":\"ttfb\",\"value\":\"12\"}")]
    public void Invalid_metrics_are_rejected(string json){Assert.Null(DiagnosticSanitizer.Sanitize(Event("$performance",json)));}
    [Theory]
    [InlineData(ConsentLevel.None)]
    [InlineData(ConsentLevel.Anonymous)]
    public void Diagnostics_require_analytics_consent(ConsentLevel consent){Assert.Null(DiagnosticSanitizer.Sanitize(Event("$performance","""{"metric":"ttfb","value":12}""",consent)));}
}
