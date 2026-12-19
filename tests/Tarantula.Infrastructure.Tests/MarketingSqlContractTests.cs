namespace Tarantula.Infrastructure.Tests;
/// <summary>Guards the reviewed view's financial safety contract without any database connection.</summary>
public sealed class MarketingSqlContractTests
{
    private static string ViewSql()
    {
        var directory = new DirectoryInfo(AppContext.BaseDirectory);
        while (directory is not null)
        {
            var file = Path.Combine(directory.FullName, "docs", "pastil", "marketing-conversions-readonly.sql");
            if (File.Exists(file)) return File.ReadAllText(file);
            directory = directory.Parent;
        }
        throw new InvalidOperationException("Run from the checkout containing the reviewed marketing view draft.");
    }
    [Fact] public void Multi_payment_targets_never_present_the_first_receipt_as_exact_target_revenue()
    {
        var sql=ViewSql();
        Assert.Contains("COUNT_BIG(*) OVER(PARTITION BY o.Id) AS AppliedPaymentCount",sql);
        Assert.Contains("COUNT_BIG(*) OVER(PARTITION BY r.CallbackType,r.TargetId)",sql);
        Assert.Contains("CASE WHEN AppliedPaymentCount=1 AND",sql);
        Assert.Contains("THEN NetRevenue END AS NetRevenue",sql);
        Assert.Contains("CASE WHEN AppliedPaymentCount=1 THEN Gross END AS Gross",sql);
        Assert.Contains("CASE WHEN AppliedPaymentCount=1 THEN Discount END AS Discount",sql);
        Assert.Contains("SELECT * FROM targets WHERE AttemptNumber=1",sql);
    }
    [Fact] public void Booking_refunds_require_an_approved_committed_matching_wallet_credit_and_deduplicate_legacy_rows()
    {
        var sql=ViewSql();
        Assert.Contains("request.Status='approved'",sql);
        Assert.Contains("w.Id=request.WalletId AND w.UserId=r.UserId AND w.Name=request.SourceKey",sql);
        Assert.Contains("w.IsIncrease=1 AND w.Painding=0 AND w.Deleted=0",sql);
        Assert.Contains("NOT EXISTS(SELECT 1 FROM tarantula.MarketingBookingRefundRequests request WHERE request.WalletId=w.Id)",sql);
        Assert.Contains("SUM(Amount) AS Amount FROM booking_refund_credits",sql);
        Assert.Contains("w.Name=CONCAT('ClinicPackageRefund:',item.Id)",sql);
        Assert.Contains("ambiguous_legacy_refund_users",sql);
        Assert.Contains("ClinicDepositRestore:",sql);
        Assert.Contains("capability.BookingRefundWorkflowAvailable=0",sql);
        Assert.Contains("context.PaymentId=t.PaymentId AND context.Consent IN (2,3)",sql);
    }
    [Fact] public void Unknown_lifetime_history_and_unapplied_test_payments_are_never_certified()
    {
        var sql=ViewSql();
        Assert.Contains("p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus='APPLIED'",sql);
        Assert.Contains("history.HasUnknownPayment=0",sql);
        Assert.Contains("legacy.UserId=t.UserId",sql);
        Assert.Contains("supported_payment_history AS",sql);
    }
}
