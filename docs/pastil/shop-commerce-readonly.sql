/* Run as the Pastil database owner after reviewing the two non-personal views.
   Existing tarantula_reader credentials and permissions are unchanged. */
CREATE OR ALTER VIEW [tarantula].[ShopPayments] AS
SELECT p.Id AS PaymentId, p.ProductOrderId AS OrderId, p.AppliedDate AS AppliedAt,
       (p.Amount + p.WalletAmount) AS AmountPaid
FROM dbo.Payments AS p
WHERE p.ProductOrderId IS NOT NULL AND p.IsSuccess = 1 AND p.AppliedDate IS NOT NULL
  AND EXISTS(SELECT 1 FROM dbo.ProductOrderStores os WHERE os.ProductOrderId=p.ProductOrderId)
  AND NOT EXISTS(SELECT 1 FROM dbo.ProductOrderStores os WHERE os.ProductOrderId=p.ProductOrderId
    AND NOT EXISTS(SELECT 1 FROM tarantula.AnalyticsEligibleVendors v WHERE v.VendorKind=1 AND v.VendorId=os.StoreId));
GO

CREATE OR ALTER VIEW [tarantula].[ShopRefunds] AS
WITH credits AS (
    SELECT w.Id,w.Name,w.UserId,w.CreateDate,w.Amount FROM dbo.Wallets w
    WHERE w.IsIncrease=1 AND w.Painding=0 AND w.Deleted=0
      AND (w.Name LIKE N'OrderCancelRefund:%' OR w.Name LIKE N'OrderItemRefund:%')
), resolved AS (
    /* The actual refund writer leaves Wallet.ProductOrderId null. Resolve its exact ledger reference. */
    SELECT w.Id,w.CreateDate,w.Amount,o.Id AS OrderId FROM credits w
    JOIN dbo.ProductOrders o ON w.Name=CONCAT(N'OrderCancelRefund:',o.Id) AND w.UserId=o.UserId
    UNION ALL
    SELECT w.Id,w.CreateDate,w.Amount,o.Id FROM credits w
    CROSS APPLY(SELECT SUBSTRING(w.Name,LEN(N'OrderItemRefund:')+1,4000) AS reference) raw
    CROSS APPLY(SELECT CHARINDEX(':',raw.reference) AS divider) d
    JOIN dbo.ProductOrderItems line ON line.Id=TRY_CONVERT(bigint,LEFT(raw.reference,CASE WHEN d.divider>0 THEN d.divider-1 ELSE 0 END))
    JOIN dbo.ProductOrderStores os ON os.Id=line.ProductOrderStoreId
    JOIN dbo.ProductOrders o ON o.Id=os.ProductOrderId AND o.UserId=w.UserId
    CROSS APPLY(SELECT TRY_CONVERT(int,SUBSTRING(raw.reference,d.divider+1,4000)) AS new_count) quantity
    WHERE w.Name=CONCAT(N'OrderItemRefund:',line.Id,':',quantity.new_count) AND d.divider>1 AND quantity.new_count>=0
)
SELECT r.Id AS RefundId,
       CAST(r.CreateDate AT TIME ZONE 'Iran Standard Time' AT TIME ZONE 'UTC' AS datetime2) AS CreatedAt, r.Amount
FROM resolved r
WHERE EXISTS(SELECT 1 FROM dbo.ProductOrderStores os WHERE os.ProductOrderId=r.OrderId)
  AND NOT EXISTS(SELECT 1 FROM dbo.ProductOrderStores os WHERE os.ProductOrderId=r.OrderId
    AND NOT EXISTS(SELECT 1 FROM tarantula.AnalyticsEligibleVendors v WHERE v.VendorKind=1 AND v.VendorId=os.StoreId));
GO
