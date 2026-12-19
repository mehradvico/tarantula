using Tarantula.Application.Abstractions;
namespace Tarantula.Application.Tests;
public sealed class EcommerceMoneyCoverageTests
{
    [Fact] public void A_linked_purchase_without_amount_does_not_turn_browser_revenue_into_zero()
    {
        var row=EcommerceRevenue.FromCoverage("IRT",0,0,1,0);
        Assert.Null(row.PurchaseValue);Assert.Equal(1,row.IncompletePurchaseFacts);Assert.Equal(0d,row.RefundValue);
    }
    [Fact] public void A_valid_numeric_zero_with_currency_remains_known_zero()
    {
        var row=EcommerceRevenue.FromCoverage("IRT",0,0,0,0);
        Assert.Equal(0d,row.PurchaseValue);Assert.Equal(0d,row.RefundValue);
    }
    [Fact] public void One_invalid_fact_withholds_the_side_instead_of_showing_a_partial_total()
    {
        var row=EcommerceRevenue.FromCoverage("IRT",120,30,1,0);
        Assert.Null(row.PurchaseValue);Assert.Equal(30d,row.RefundValue);
        var refund=EcommerceRevenue.FromCoverage("IRT",120,30,0,1);
        Assert.Equal(120d,refund.PurchaseValue);Assert.Null(refund.RefundValue);
    }
    [Theory]
    [InlineData("(unspecified)")]
    [InlineData("")]
    [InlineData("user@example.com")]
    public void An_unknown_currency_cannot_produce_a_money_total(string currency)
    {
        var row=EcommerceRevenue.FromCoverage(currency,120,30,0,0);
        Assert.Null(row.PurchaseValue);Assert.Null(row.RefundValue);
    }
    [Fact] public void Nonfinite_negative_and_overflowed_sums_remain_unknown()
    {
        foreach(var amount in new[]{double.NaN,double.PositiveInfinity,double.NegativeInfinity,-1d})
            Assert.Null(EcommerceRevenue.FromCoverage("IRT",amount,0,0,0).PurchaseValue);
    }
}
