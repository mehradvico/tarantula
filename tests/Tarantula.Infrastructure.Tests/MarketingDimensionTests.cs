using Tarantula.Infrastructure.Marketing;
namespace Tarantula.Infrastructure.Tests;
public sealed class MarketingDimensionTests
{
    [Theory]
    [InlineData("https://app.test/store/products/123?token=secret", "/store/products/:id")]
    [InlineData("https://app.test/clinic/center-123", "/clinic/center-:id")]
    [InlineData("https://app.test/reserve/order-123", null)]
    public void Event_pages_expose_public_route_templates_only(string value,string? expected)
        => Assert.Equal(expected,MarketingDimensions.Page(value));
    [Fact] public void Exposure_keeps_only_valid_public_keys_with_safe_numeric_revision()
    {
        var valid=MarketingDimensions.ExperimentExposure("experiment_exposure","checkout-copy","B",3);
        Assert.Equal("checkout-copy",valid.Experiment);Assert.Equal("B",valid.Variant);Assert.Equal(3L,valid.Revision);
        Assert.Null(MarketingDimensions.ExperimentExposure("purchase","checkout-copy","B",3).Experiment);
        Assert.Null(MarketingDimensions.ExperimentExposure("experiment_exposure","constructor","B",3).Experiment);
        Assert.Null(MarketingDimensions.ExperimentExposure("experiment_exposure","checkout","user@example.com",3).Variant);
        Assert.Null(MarketingDimensions.ExperimentExposure("experiment_exposure","checkout","B",0).Revision);
        Assert.Null(MarketingDimensions.ExperimentExposure("experiment_exposure","checkout","B",9007199254740992).Revision);
    }
    [Theory]
    [InlineData("summer/social+paid", "summer/social+paid")]
    [InlineData("09121234567", null)]
    [InlineData("۰۹۱۲۱۲۳۴۵۶۷", null)]
    [InlineData("٠٩١٢١٢٣٤٥٦٧", null)]
    [InlineData("+98 (912) 123-4567", null)]
    [InlineData("۰۹۱۲ ۱۲۳ ۴۵۶۷", null)]
    [InlineData("user@example.com", null)]
    public void Campaign_labels_preserve_SDK_syntax_and_reject_contact_like_values(string input,string? expected)
        => Assert.Equal(expected,MarketingDimensions.CampaignTag(input));
    [Theory]
    [InlineData(null, "unknown")]
    [InlineData("Mozilla/5.0", "unknown")]
    [InlineData("Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)", "tablet")]
    [InlineData("Mozilla/5.0 (Linux; Android 14) AppleWebKit Chrome Mobile Safari", "mobile")]
    [InlineData("Mozilla/5.0 (Linux; Android 14) AppleWebKit Chrome Safari", "tablet")]
    [InlineData("Mozilla/5.0 (Windows NT 10.0; Win64; x64)", "desktop")]
    [InlineData("Googlebot (Windows NT 10.0)", "unknown")]
    public void Device_is_coarse_and_unrecognized_agents_remain_unknown(string? agent,string expected)
        => Assert.Equal(expected,MarketingDimensions.Device(agent));
    [Theory]
    [InlineData("  تهران  ", "تهران")]
    [InlineData("New York", "New York")]
    [InlineData("user@example.com", null)]
    [InlineData("تهران ۰۹۱۲۱۲۳۴۵۶۷", null)]
    [InlineData(null, null)]
    public void Public_Vendor_city_is_normalized_and_rejects_personal_location_payloads(string? value,string? expected)
        => Assert.Equal(expected,MarketingDimensions.VendorCity(value));
}
