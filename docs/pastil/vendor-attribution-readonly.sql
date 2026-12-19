/* Prepared only. Install backend/scripts/AddAnalyticsAttribution.sql first.
   Run as owner; application reporting remains SELECT-only. No credentials or grants changed. */
CREATE OR ALTER VIEW tarantula.AnalyticsVendorProducts AS
SELECT i.StoreId AS VendorId, i.ProductId, i.Id AS ProductItemId, COALESCE(p.Name, N'') AS ProductName
FROM dbo.ProductItems i JOIN dbo.Products p ON p.Id = i.ProductId
JOIN tarantula.AnalyticsEligibleVendors v ON v.VendorKind=1 AND v.VendorId=i.StoreId;
GO

/* A purchase belongs to its first applied successful payment, never a later debt payment.
   Owner is checked again against the actual order/reservation. No visitor/account data leaves this view. */
CREATE OR ALTER VIEW tarantula.AnalyticsLinkPurchases AS
WITH paid AS (
    SELECT p.Id, p.CallBackTypeLabel, COALESCE(p.CallBackId, p.ProductOrderId) AS TargetId, p.AppliedDate,
        ROW_NUMBER() OVER (PARTITION BY p.CallBackTypeLabel, COALESCE(p.CallBackId, p.ProductOrderId)
                           ORDER BY p.AppliedDate, p.Id) AS Position
    FROM dbo.Payments p
    WHERE p.IsSuccess = 1 AND p.AppliedDate IS NOT NULL
      AND p.CallBackTypeLabel IN ('ProductOrder','ClinicReserve','GroomerReserve','CoachReserve','SchoolReserve','PansionReserve')
), owners AS (
    SELECT 'store' AS VendorKind, os.StoreId AS VendorId, 'ProductOrder' AS TargetType, o.Id AS TargetId
    FROM dbo.ProductOrders o JOIN dbo.ProductOrderStores os ON os.ProductOrderId = o.Id
    WHERE o.IsPaid = 1 AND o.Deleted = 0 AND os.Deleted = 0
      AND NOT EXISTS (SELECT 1 FROM dbo.Codes c WHERE c.Id = o.ProductOrderStateId AND c.Label = N'ProductOrderState_Canceled')
    UNION ALL
    SELECT 'clinic', r.ClinicId, 'ClinicReserve', CAST(r.Id AS nvarchar(450)) FROM dbo.ClinicReserves r WHERE r.IsReserved = 1 AND r.IsCancel = 0
    UNION ALL
    SELECT 'groomer', r.GroomerId, 'GroomerReserve', CAST(r.Id AS nvarchar(450)) FROM dbo.GroomerReserves r WHERE r.IsReserved = 1 AND r.IsCancel = 0
    UNION ALL
    SELECT 'coach', r.CoachId, 'CoachReserve', CAST(r.Id AS nvarchar(450)) FROM dbo.CoachReserves r WHERE r.IsReserved = 1 AND r.IsCancel = 0
    UNION ALL
    SELECT 'school', c.SchoolId, 'SchoolReserve', CAST(r.Id AS nvarchar(450)) FROM dbo.SchoolReserves r JOIN dbo.SchoolCourses c ON c.Id = r.SchoolCourseId WHERE r.IsReserved = 1 AND r.IsCancel = 0
    UNION ALL
    SELECT 'pansion', r.PansionId, 'PansionReserve', CAST(r.Id AS nvarchar(450)) FROM dbo.PansionReserves r WHERE r.IsReserved = 1 AND r.IsCancel = 0
)
SELECT DISTINCT a.VendorKind, a.VendorId, a.LinkId,
       CONCAT(p.CallBackTypeLabel, ':', p.TargetId) AS PurchaseId, p.AppliedDate AS PaidAt
FROM paid p JOIN dbo.PaymentLinkAttributions a ON a.PaymentId = p.Id
JOIN tarantula.AnalyticsEligibleVendors allowed ON allowed.VendorId=a.VendorId
  AND allowed.VendorKind=CASE a.VendorKind WHEN 'store' THEN 1 WHEN 'clinic' THEN 2 WHEN 'groomer' THEN 3 WHEN 'coach' THEN 4 WHEN 'pansion' THEN 5 WHEN 'school' THEN 6 END
JOIN owners o ON o.TargetType = p.CallBackTypeLabel AND o.TargetId = p.TargetId
             AND o.VendorKind = a.VendorKind AND o.VendorId = a.VendorId
WHERE p.Position = 1;
GO
