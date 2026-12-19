/* OWNER REVIEW: additive reporting history only; never execute through the application.
   All retained business states are preserved, subject to today's AnalyticsEligibleVendors policy.
   Users excludes deleted accounts and exposes no names/contact. Payments retains every attempt for eligible
   known targets and generic other payments (wallet/AI/trip/etc.) without raw callback IDs or labels.
   Source dates are Iran wall time; only strict APPLIED AppliedDate is trusted UTC. The legacy migration
   copied local CreateDate into AppliedDate: legacy_success PaidAt therefore stays unknown.
   Recorded Amount: order.Price, reserve.Price, payment.Amount+WalletAmount (IRT); not net revenue/profit or settlement.
   Test receipts never become paid production evidence. Flags alone never become APPLIED.
   No events, sessions, UTM, costs, refunds, balances, secrets, permissions or business data are written.
   Check query plans and retained-history completeness separately. This script certifies neither.
*/
CREATE OR ALTER VIEW tarantula.HistoryUsers AS
SELECT CONVERT(varchar(160),u.Id) AS RecordId,u.Id AS UserId,CAST(CASE WHEN u.CreateDate>='19000101' AND u.CreateDate<'99990101' THEN u.CreateDate END AT TIME ZONE 'Iran Standard Time' AT TIME ZONE 'UTC' AS datetime2) AS CreatedAt,
    CAST(NULL AS datetime2) AS PaidAt,CAST('user' AS varchar(16)) AS Kind,CAST(NULL AS bigint) AS VendorId,
    CAST(NULL AS varchar(160)) AS TargetId,CAST(CASE WHEN u.Locked=1 THEN 'locked' ELSE 'registered' END AS varchar(24)) AS Status,
    CAST(NULL AS bit) AS IsPaid,CAST(NULL AS decimal(19,4)) AS Amount,CAST('recorded' AS varchar(24)) AS Evidence
FROM dbo.Users u WHERE u.Deleted=0;
GO
CREATE OR ALTER VIEW tarantula.HistoryOrders AS
SELECT CONVERT(varchar(160),o.Id) AS RecordId,o.UserId,CAST(CASE WHEN o.CreateDate>='19000101' AND o.CreateDate<'99990101' THEN o.CreateDate END AT TIME ZONE 'Iran Standard Time' AT TIME ZONE 'UTC' AS datetime2) AS CreatedAt,
    CAST(receipt.AppliedAt AS datetime2) AS PaidAt,CAST('store' AS varchar(16)) AS Kind,
    CASE WHEN vendors.VendorCount=1 THEN vendors.VendorId END AS VendorId,CONVERT(varchar(160),o.Id) AS TargetId,
    CAST(CASE WHEN o.CancelledDate IS NOT NULL OR EXISTS(SELECT 1 FROM dbo.Codes c WHERE c.Id=o.ProductOrderStateId AND c.Label='ProductOrderState_Canceled') THEN 'cancelled'
        WHEN o.Deleted=1 THEN 'deleted' WHEN o.UserReceivedDate IS NOT NULL THEN 'completed'
        WHEN o.IsPaid=1 THEN 'paid' ELSE 'pending' END AS varchar(24)) AS Status,
    CAST(CASE WHEN receipt.HasApplied=1 OR receipt.HasLegacy=1 THEN 1 WHEN receipt.HasTest=1 THEN NULL ELSE o.IsPaid END AS bit) AS IsPaid,TRY_CONVERT(decimal(19,4),o.Price) AS Amount,
    CAST(CASE WHEN receipt.HasApplied=1 THEN 'applied' WHEN receipt.HasLegacy=1 THEN 'legacy_success' WHEN receipt.HasTest=1 THEN 'test' WHEN o.IsPaid=1 THEN 'recorded_paid' ELSE 'recorded' END AS varchar(24)) AS Evidence
FROM dbo.ProductOrders o
CROSS APPLY(SELECT COUNT(DISTINCT os.StoreId) AS VendorCount,MIN(os.StoreId) AS VendorId FROM dbo.ProductOrderStores os WHERE os.ProductOrderId=o.Id) vendors
OUTER APPLY (
    SELECT MIN(CASE WHEN p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus='APPLIED' THEN p.AppliedDate END) AS AppliedAt,
        MAX(CASE WHEN p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus='APPLIED' THEN 1 ELSE 0 END) AS HasApplied,
        MAX(CASE WHEN p.IsSuccess=1 AND (p.GatewayStatus IS NULL OR p.GatewayStatus NOT LIKE 'TEST[_]%')
            AND (p.AppliedDate IS NULL OR p.GatewayStatus IS NULL OR p.GatewayStatus<>'APPLIED') THEN 1 ELSE 0 END) AS HasLegacy,
        MAX(CASE WHEN p.GatewayStatus LIKE 'TEST[_]%' THEN 1 ELSE 0 END) AS HasTest
    FROM dbo.Payments p WHERE p.UserId=o.UserId AND (p.CallBackTypeLabel IS NULL OR p.CallBackTypeLabel NOT IN ('ClinicReserve','GroomerReserve','CoachReserve','PansionReserve','SchoolReserve')) AND (p.ProductOrderId=o.Id OR (p.ProductOrderId IS NULL AND p.CallBackTypeLabel='ProductOrder' AND p.CallBackId=o.Id))
) receipt
WHERE vendors.VendorCount>0 AND NOT EXISTS(SELECT 1 FROM dbo.ProductOrderStores os WHERE os.ProductOrderId=o.Id
    AND NOT EXISTS(SELECT 1 FROM tarantula.AnalyticsEligibleVendors v WHERE v.VendorKind=1 AND v.VendorId=os.StoreId));
GO
CREATE OR ALTER VIEW tarantula.HistoryBookings AS
SELECT CONVERT(varchar(160),CONCAT('ClinicReserve:',r.Id)) AS RecordId,r.BookerId AS UserId,
    CAST(CASE WHEN r.CreateDate>='19000101' AND r.CreateDate<'99990101' THEN r.CreateDate END AT TIME ZONE 'Iran Standard Time' AT TIME ZONE 'UTC' AS datetime2) AS CreatedAt,
    CAST(CASE WHEN receipt.HasApplied=1 THEN receipt.AppliedAt WHEN receipt.HasTest=1 AND COALESCE(receipt.HasLegacy,0)=0 THEN NULL ELSE CAST(CASE WHEN r.PaidDate>='19000101' AND r.PaidDate<'99990101' THEN r.PaidDate END AT TIME ZONE 'Iran Standard Time' AT TIME ZONE 'UTC' AS datetime2) END AS datetime2) AS PaidAt,
    CAST('clinic' AS varchar(16)) AS Kind,r.ClinicId AS VendorId,
    CONVERT(varchar(160),CONCAT('ClinicReserve:',r.Id)) AS TargetId,
    CAST(CASE WHEN r.IsCancel=1 THEN 'cancelled' WHEN r.DoneDate IS NOT NULL THEN 'completed' WHEN r.IsReserved=1 THEN 'paid' ELSE 'pending' END AS varchar(24)) AS Status,
    CAST(CASE WHEN receipt.HasApplied=1 OR receipt.HasLegacy=1 THEN 1 WHEN receipt.HasTest=1 THEN NULL ELSE r.IsReserved END AS bit) AS IsPaid,TRY_CONVERT(decimal(19,4),r.Price) AS Amount,
    CAST(CASE WHEN receipt.HasApplied=1 THEN 'applied' WHEN receipt.HasLegacy=1 THEN 'legacy_success' WHEN receipt.HasTest=1 THEN 'test' WHEN r.IsReserved=1 THEN 'recorded_paid' ELSE 'recorded' END AS varchar(24)) AS Evidence
FROM dbo.ClinicReserves r 
JOIN tarantula.AnalyticsEligibleVendors v ON v.VendorKind=2 AND v.VendorId=r.ClinicId
OUTER APPLY (
    SELECT MIN(CASE WHEN p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus='APPLIED' THEN p.AppliedDate END) AS AppliedAt,
        MAX(CASE WHEN p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus='APPLIED' THEN 1 ELSE 0 END) AS HasApplied,
        MAX(CASE WHEN p.IsSuccess=1 AND (p.GatewayStatus IS NULL OR p.GatewayStatus NOT LIKE 'TEST[_]%')
            AND (p.AppliedDate IS NULL OR p.GatewayStatus IS NULL OR p.GatewayStatus<>'APPLIED') THEN 1 ELSE 0 END) AS HasLegacy,
        MAX(CASE WHEN p.GatewayStatus LIKE 'TEST[_]%' THEN 1 ELSE 0 END) AS HasTest
    FROM dbo.Payments p WHERE p.ProductOrderId IS NULL AND p.CallBackTypeLabel='ClinicReserve' AND p.CallBackId=CONVERT(varchar(40),r.Id) AND p.UserId=r.BookerId
) receipt
UNION ALL
SELECT CONVERT(varchar(160),CONCAT('GroomerReserve:',r.Id)) AS RecordId,r.BookerId AS UserId,
    CAST(CASE WHEN r.CreateDate>='19000101' AND r.CreateDate<'99990101' THEN r.CreateDate END AT TIME ZONE 'Iran Standard Time' AT TIME ZONE 'UTC' AS datetime2) AS CreatedAt,
    CAST(CASE WHEN receipt.HasApplied=1 THEN receipt.AppliedAt WHEN receipt.HasTest=1 AND COALESCE(receipt.HasLegacy,0)=0 THEN NULL ELSE CAST(CASE WHEN r.PaidDate>='19000101' AND r.PaidDate<'99990101' THEN r.PaidDate END AT TIME ZONE 'Iran Standard Time' AT TIME ZONE 'UTC' AS datetime2) END AS datetime2) AS PaidAt,
    CAST('groomer' AS varchar(16)) AS Kind,r.GroomerId AS VendorId,
    CONVERT(varchar(160),CONCAT('GroomerReserve:',r.Id)) AS TargetId,
    CAST(CASE WHEN r.IsCancel=1 THEN 'cancelled' WHEN r.DoneDate IS NOT NULL THEN 'completed' WHEN r.IsReserved=1 THEN 'paid' ELSE 'pending' END AS varchar(24)) AS Status,
    CAST(CASE WHEN receipt.HasApplied=1 OR receipt.HasLegacy=1 THEN 1 WHEN receipt.HasTest=1 THEN NULL ELSE r.IsReserved END AS bit) AS IsPaid,TRY_CONVERT(decimal(19,4),r.Price) AS Amount,
    CAST(CASE WHEN receipt.HasApplied=1 THEN 'applied' WHEN receipt.HasLegacy=1 THEN 'legacy_success' WHEN receipt.HasTest=1 THEN 'test' WHEN r.IsReserved=1 THEN 'recorded_paid' ELSE 'recorded' END AS varchar(24)) AS Evidence
FROM dbo.GroomerReserves r 
JOIN tarantula.AnalyticsEligibleVendors v ON v.VendorKind=3 AND v.VendorId=r.GroomerId
OUTER APPLY (
    SELECT MIN(CASE WHEN p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus='APPLIED' THEN p.AppliedDate END) AS AppliedAt,
        MAX(CASE WHEN p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus='APPLIED' THEN 1 ELSE 0 END) AS HasApplied,
        MAX(CASE WHEN p.IsSuccess=1 AND (p.GatewayStatus IS NULL OR p.GatewayStatus NOT LIKE 'TEST[_]%')
            AND (p.AppliedDate IS NULL OR p.GatewayStatus IS NULL OR p.GatewayStatus<>'APPLIED') THEN 1 ELSE 0 END) AS HasLegacy,
        MAX(CASE WHEN p.GatewayStatus LIKE 'TEST[_]%' THEN 1 ELSE 0 END) AS HasTest
    FROM dbo.Payments p WHERE p.ProductOrderId IS NULL AND p.CallBackTypeLabel='GroomerReserve' AND p.CallBackId=CONVERT(varchar(40),r.Id) AND p.UserId=r.BookerId
) receipt
UNION ALL
SELECT CONVERT(varchar(160),CONCAT('CoachReserve:',r.Id)) AS RecordId,r.BookerId AS UserId,
    CAST(CASE WHEN r.CreateDate>='19000101' AND r.CreateDate<'99990101' THEN r.CreateDate END AT TIME ZONE 'Iran Standard Time' AT TIME ZONE 'UTC' AS datetime2) AS CreatedAt,
    CAST(CASE WHEN receipt.HasApplied=1 THEN receipt.AppliedAt WHEN receipt.HasTest=1 AND COALESCE(receipt.HasLegacy,0)=0 THEN NULL ELSE CAST(CASE WHEN r.PaidDate>='19000101' AND r.PaidDate<'99990101' THEN r.PaidDate END AT TIME ZONE 'Iran Standard Time' AT TIME ZONE 'UTC' AS datetime2) END AS datetime2) AS PaidAt,
    CAST('coach' AS varchar(16)) AS Kind,r.CoachId AS VendorId,
    CONVERT(varchar(160),CONCAT('CoachReserve:',r.Id)) AS TargetId,
    CAST(CASE WHEN r.IsCancel=1 THEN 'cancelled' WHEN r.DoneDate IS NOT NULL THEN 'completed' WHEN r.IsReserved=1 THEN 'paid' ELSE 'pending' END AS varchar(24)) AS Status,
    CAST(CASE WHEN receipt.HasApplied=1 OR receipt.HasLegacy=1 THEN 1 WHEN receipt.HasTest=1 THEN NULL ELSE r.IsReserved END AS bit) AS IsPaid,TRY_CONVERT(decimal(19,4),r.Price) AS Amount,
    CAST(CASE WHEN receipt.HasApplied=1 THEN 'applied' WHEN receipt.HasLegacy=1 THEN 'legacy_success' WHEN receipt.HasTest=1 THEN 'test' WHEN r.IsReserved=1 THEN 'recorded_paid' ELSE 'recorded' END AS varchar(24)) AS Evidence
FROM dbo.CoachReserves r 
JOIN tarantula.AnalyticsEligibleVendors v ON v.VendorKind=4 AND v.VendorId=r.CoachId
OUTER APPLY (
    SELECT MIN(CASE WHEN p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus='APPLIED' THEN p.AppliedDate END) AS AppliedAt,
        MAX(CASE WHEN p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus='APPLIED' THEN 1 ELSE 0 END) AS HasApplied,
        MAX(CASE WHEN p.IsSuccess=1 AND (p.GatewayStatus IS NULL OR p.GatewayStatus NOT LIKE 'TEST[_]%')
            AND (p.AppliedDate IS NULL OR p.GatewayStatus IS NULL OR p.GatewayStatus<>'APPLIED') THEN 1 ELSE 0 END) AS HasLegacy,
        MAX(CASE WHEN p.GatewayStatus LIKE 'TEST[_]%' THEN 1 ELSE 0 END) AS HasTest
    FROM dbo.Payments p WHERE p.ProductOrderId IS NULL AND p.CallBackTypeLabel='CoachReserve' AND p.CallBackId=CONVERT(varchar(40),r.Id) AND p.UserId=r.BookerId
) receipt
UNION ALL
SELECT CONVERT(varchar(160),CONCAT('PansionReserve:',r.Id)) AS RecordId,r.BookerId AS UserId,
    CAST(CASE WHEN r.CreateDate>='19000101' AND r.CreateDate<'99990101' THEN r.CreateDate END AT TIME ZONE 'Iran Standard Time' AT TIME ZONE 'UTC' AS datetime2) AS CreatedAt,
    CAST(CASE WHEN receipt.HasApplied=1 THEN receipt.AppliedAt WHEN receipt.HasTest=1 AND COALESCE(receipt.HasLegacy,0)=0 THEN NULL ELSE CAST(NULL AS datetime2) END AS datetime2) AS PaidAt,
    CAST('pansion' AS varchar(16)) AS Kind,r.PansionId AS VendorId,
    CONVERT(varchar(160),CONCAT('PansionReserve:',r.Id)) AS TargetId,
    CAST(CASE WHEN r.IsCancel=1 THEN 'cancelled' WHEN r.DoneDate IS NOT NULL THEN 'completed' WHEN r.IsReserved=1 THEN 'paid' ELSE 'pending' END AS varchar(24)) AS Status,
    CAST(CASE WHEN receipt.HasApplied=1 OR receipt.HasLegacy=1 THEN 1 WHEN receipt.HasTest=1 THEN NULL ELSE r.IsReserved END AS bit) AS IsPaid,TRY_CONVERT(decimal(19,4),r.Price) AS Amount,
    CAST(CASE WHEN receipt.HasApplied=1 THEN 'applied' WHEN receipt.HasLegacy=1 THEN 'legacy_success' WHEN receipt.HasTest=1 THEN 'test' WHEN r.IsReserved=1 THEN 'recorded_paid' ELSE 'recorded' END AS varchar(24)) AS Evidence
FROM dbo.PansionReserves r 
JOIN tarantula.AnalyticsEligibleVendors v ON v.VendorKind=5 AND v.VendorId=r.PansionId
OUTER APPLY (
    SELECT MIN(CASE WHEN p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus='APPLIED' THEN p.AppliedDate END) AS AppliedAt,
        MAX(CASE WHEN p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus='APPLIED' THEN 1 ELSE 0 END) AS HasApplied,
        MAX(CASE WHEN p.IsSuccess=1 AND (p.GatewayStatus IS NULL OR p.GatewayStatus NOT LIKE 'TEST[_]%')
            AND (p.AppliedDate IS NULL OR p.GatewayStatus IS NULL OR p.GatewayStatus<>'APPLIED') THEN 1 ELSE 0 END) AS HasLegacy,
        MAX(CASE WHEN p.GatewayStatus LIKE 'TEST[_]%' THEN 1 ELSE 0 END) AS HasTest
    FROM dbo.Payments p WHERE p.ProductOrderId IS NULL AND p.CallBackTypeLabel='PansionReserve' AND p.CallBackId=CONVERT(varchar(40),r.Id) AND p.UserId=r.BookerId
) receipt
UNION ALL
SELECT CONVERT(varchar(160),CONCAT('SchoolReserve:',r.Id)) AS RecordId,r.BookerId AS UserId,
    CAST(CASE WHEN r.CreateDate>='19000101' AND r.CreateDate<'99990101' THEN r.CreateDate END AT TIME ZONE 'Iran Standard Time' AT TIME ZONE 'UTC' AS datetime2) AS CreatedAt,
    CAST(CASE WHEN receipt.HasApplied=1 THEN receipt.AppliedAt WHEN receipt.HasTest=1 AND COALESCE(receipt.HasLegacy,0)=0 THEN NULL ELSE CAST(NULL AS datetime2) END AS datetime2) AS PaidAt,
    CAST('school' AS varchar(16)) AS Kind,course.SchoolId AS VendorId,
    CONVERT(varchar(160),CONCAT('SchoolReserve:',r.Id)) AS TargetId,
    CAST(CASE WHEN r.IsCancel=1 THEN 'cancelled' WHEN r.DoneDate IS NOT NULL THEN 'completed' WHEN r.IsReserved=1 THEN 'paid' ELSE 'pending' END AS varchar(24)) AS Status,
    CAST(CASE WHEN receipt.HasApplied=1 OR receipt.HasLegacy=1 THEN 1 WHEN receipt.HasTest=1 THEN NULL ELSE r.IsReserved END AS bit) AS IsPaid,TRY_CONVERT(decimal(19,4),r.Price) AS Amount,
    CAST(CASE WHEN receipt.HasApplied=1 THEN 'applied' WHEN receipt.HasLegacy=1 THEN 'legacy_success' WHEN receipt.HasTest=1 THEN 'test' WHEN r.IsReserved=1 THEN 'recorded_paid' ELSE 'recorded' END AS varchar(24)) AS Evidence
FROM dbo.SchoolReserves r JOIN dbo.SchoolCourses course ON course.Id=r.SchoolCourseId
JOIN tarantula.AnalyticsEligibleVendors v ON v.VendorKind=6 AND v.VendorId=course.SchoolId
OUTER APPLY (
    SELECT MIN(CASE WHEN p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus='APPLIED' THEN p.AppliedDate END) AS AppliedAt,
        MAX(CASE WHEN p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus='APPLIED' THEN 1 ELSE 0 END) AS HasApplied,
        MAX(CASE WHEN p.IsSuccess=1 AND (p.GatewayStatus IS NULL OR p.GatewayStatus NOT LIKE 'TEST[_]%')
            AND (p.AppliedDate IS NULL OR p.GatewayStatus IS NULL OR p.GatewayStatus<>'APPLIED') THEN 1 ELSE 0 END) AS HasLegacy,
        MAX(CASE WHEN p.GatewayStatus LIKE 'TEST[_]%' THEN 1 ELSE 0 END) AS HasTest
    FROM dbo.Payments p WHERE p.ProductOrderId IS NULL AND p.CallBackTypeLabel='SchoolReserve' AND p.CallBackId=CONVERT(varchar(40),r.Id) AND p.UserId=r.BookerId
) receipt;
GO
CREATE OR ALTER VIEW tarantula.HistoryPayments AS
SELECT CONVERT(varchar(160),p.Id) AS RecordId,p.UserId,CAST(CASE WHEN p.CreateDate>='19000101' AND p.CreateDate<'99990101' THEN p.CreateDate END AT TIME ZONE 'Iran Standard Time' AT TIME ZONE 'UTC' AS datetime2) AS CreatedAt,
    CAST(CASE WHEN p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus='APPLIED' THEN p.AppliedDate END AS datetime2) AS PaidAt,
    CAST(CASE WHEN p.ProductOrderId IS NOT NULL OR p.CallBackTypeLabel='ProductOrder' THEN 'store'
        WHEN p.CallBackTypeLabel IN ('ClinicReserve','GroomerReserve','CoachReserve','PansionReserve','SchoolReserve') THEN booking.Kind ELSE 'other' END AS varchar(16)) AS Kind,
    CASE WHEN p.ProductOrderId IS NOT NULL OR p.CallBackTypeLabel='ProductOrder' THEN orders.VendorId ELSE booking.VendorId END AS VendorId,
    CAST(CASE WHEN p.ProductOrderId IS NOT NULL OR p.CallBackTypeLabel='ProductOrder' THEN orders.TargetId
        WHEN p.CallBackTypeLabel IN ('ClinicReserve','GroomerReserve','CoachReserve','PansionReserve','SchoolReserve') THEN booking.TargetId END AS varchar(160)) AS TargetId,
    CAST(CASE WHEN p.GatewayStatus LIKE 'TEST[_]%' THEN 'test' WHEN p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus='APPLIED' THEN 'applied'
        WHEN p.IsSuccess=1 THEN 'legacy_success' WHEN p.IsSuccess=0 THEN 'failed' ELSE 'pending' END AS varchar(24)) AS Status,
    CAST(CASE WHEN p.GatewayStatus LIKE 'TEST[_]%' THEN NULL ELSE p.IsSuccess END AS bit) AS IsPaid,
    TRY_CONVERT(decimal(19,4),TRY_CONVERT(decimal(19,4),p.Amount)+TRY_CONVERT(decimal(19,4),p.WalletAmount)) AS Amount,
    CAST(CASE WHEN p.GatewayStatus LIKE 'TEST[_]%' THEN 'test' WHEN p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus='APPLIED' THEN 'applied'
        WHEN p.IsSuccess=1 THEN 'legacy_success' WHEN p.IsSuccess=0 THEN 'failed' ELSE 'pending' END AS varchar(24)) AS Evidence
FROM dbo.Payments p
LEFT JOIN tarantula.HistoryOrders orders ON orders.RecordId=COALESCE(p.ProductOrderId,
    CASE WHEN p.CallBackTypeLabel='ProductOrder' THEN p.CallBackId END) AND orders.UserId=p.UserId
LEFT JOIN tarantula.HistoryBookings booking ON booking.RecordId=CONCAT(p.CallBackTypeLabel,':',p.CallBackId) AND booking.UserId=p.UserId
    AND p.CallBackTypeLabel IN ('ClinicReserve','GroomerReserve','CoachReserve','PansionReserve','SchoolReserve')
WHERE ((p.ProductOrderId IS NOT NULL OR p.CallBackTypeLabel='ProductOrder') AND orders.RecordId IS NOT NULL
        AND (p.CallBackTypeLabel IS NULL OR p.CallBackTypeLabel NOT IN ('ClinicReserve','GroomerReserve','CoachReserve','PansionReserve','SchoolReserve')))
    OR (p.ProductOrderId IS NULL AND p.CallBackTypeLabel IN ('ClinicReserve','GroomerReserve','CoachReserve','PansionReserve','SchoolReserve') AND booking.RecordId IS NOT NULL)
    OR (p.ProductOrderId IS NULL AND (p.CallBackTypeLabel IS NULL OR p.CallBackTypeLabel NOT IN ('ProductOrder','ClinicReserve','GroomerReserve','CoachReserve','PansionReserve','SchoolReserve')));
GO
