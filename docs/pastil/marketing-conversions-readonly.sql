/* DRAFT FOR DATABASE OWNER REVIEW ONLY. Never executed by this implementation.
   Optional additive view on a read-only replica. Requires AnalyticsEligibleVendors.
   Does not alter tables, users, grants, flags, existing views or data.
   Payment.AppliedDate is UTC; venue/order lifecycle dates are Iran local wall time.
   Strict APPLIED excludes TEST_APPLIED and unverified legacy success states.
   Money is IRT (toman). Gross/discount are the payment's online payable snapshot,
   not catalogue GMV or off-platform amounts. Missing snapshots remain NULL.
   Historical cancelled/refunded conversions stay present. Exactly one earliest
   APPLIED payment per target; repeat successful attempts never create a new conversion.
   Booking refunds use approved ReservationRefundRequests -> committed WalletId plus exact legacy reserve refund keys.
   Failed-payment compensation is excluded because its receipt was never part of an APPLIED conversion.
   NetRevenue is original online gateway+wallet funding minus committed refunds, not total venue GMV or profit.
   Multiple APPLIED rows for one target can be genuine debt payments or anomalies.
   Keep one canonical conversion but NULL gross/discount/net instead of undercounting cash.
   City is the known public Vendor city reference, never a customer location.
   Multi-Vendor orders have no single city; no user address/IP city is inferred.
   Costs and attribution are deliberately absent until independently approved.
   FirstPaidAt also requires schema extended property MarketingLifetimeHistoryVerified=1; absent means uncertified. The adapter additionally requires MarketingHistoryCoverageVerified=false by default.
   FirstObservedPaidAt scans supported APPLIED history across ALL Vendor eligibility states.
   Requires installer-provided context/refund/capability helper views; recent optional tables are never mandatory.
   Missing refund workflow or unresolved legacy package credits withhold booking amounts instead of asserting zero.
   ClinicDepositRestore reconciliation preserves refund facts but makes net funding uncertain (NULL).
*/
CREATE OR ALTER VIEW tarantula.MarketingConversions AS
WITH reserve_targets AS (
    SELECT CAST('ClinicReserve' AS varchar(32)) AS CallbackType, CONVERT(varchar(40),r.Id) AS TargetId,
        CAST('clinic' AS varchar(16)) AS VendorKind, r.ClinicId AS VendorId, r.ClinicServiceId AS ServiceId,
        r.BookerId AS UserId, r.IsCancel AS IsCancelled,
        CAST(r.DoneDate AT TIME ZONE 'Iran Standard Time' AT TIME ZONE 'UTC' AS datetime2) AS CompletedAt,
        CAST(r.CancelDate AT TIME ZONE 'Iran Standard Time' AT TIME ZONE 'UTC' AS datetime2) AS CancelledAt
    FROM dbo.ClinicReserves r
    JOIN tarantula.AnalyticsEligibleVendors v ON v.VendorKind=2 AND v.VendorId=r.ClinicId
    UNION ALL
    SELECT CAST('GroomerReserve' AS varchar(32)) AS CallbackType, CONVERT(varchar(40),r.Id) AS TargetId,
        CAST('groomer' AS varchar(16)) AS VendorKind, r.GroomerId AS VendorId, r.GroomerServiceId AS ServiceId,
        r.BookerId AS UserId, r.IsCancel AS IsCancelled,
        CAST(r.DoneDate AT TIME ZONE 'Iran Standard Time' AT TIME ZONE 'UTC' AS datetime2) AS CompletedAt,
        CAST(r.CancelDate AT TIME ZONE 'Iran Standard Time' AT TIME ZONE 'UTC' AS datetime2) AS CancelledAt
    FROM dbo.GroomerReserves r
    JOIN tarantula.AnalyticsEligibleVendors v ON v.VendorKind=3 AND v.VendorId=r.GroomerId
    UNION ALL
    SELECT CAST('CoachReserve' AS varchar(32)) AS CallbackType, CONVERT(varchar(40),r.Id) AS TargetId,
        CAST('coach' AS varchar(16)) AS VendorKind, r.CoachId AS VendorId, r.CoachServiceId AS ServiceId,
        r.BookerId AS UserId, r.IsCancel AS IsCancelled,
        CAST(r.DoneDate AT TIME ZONE 'Iran Standard Time' AT TIME ZONE 'UTC' AS datetime2) AS CompletedAt,
        CAST(r.CancelDate AT TIME ZONE 'Iran Standard Time' AT TIME ZONE 'UTC' AS datetime2) AS CancelledAt
    FROM dbo.CoachReserves r
    JOIN tarantula.AnalyticsEligibleVendors v ON v.VendorKind=4 AND v.VendorId=r.CoachId
    UNION ALL
    SELECT CAST('PansionReserve' AS varchar(32)) AS CallbackType, CONVERT(varchar(40),r.Id) AS TargetId,
        CAST('pansion' AS varchar(16)) AS VendorKind, r.PansionId AS VendorId, NULL AS ServiceId,
        r.BookerId AS UserId, r.IsCancel AS IsCancelled,
        CAST(r.DoneDate AT TIME ZONE 'Iran Standard Time' AT TIME ZONE 'UTC' AS datetime2) AS CompletedAt,
        CAST(r.CancelDate AT TIME ZONE 'Iran Standard Time' AT TIME ZONE 'UTC' AS datetime2) AS CancelledAt
    FROM dbo.PansionReserves r
    JOIN tarantula.AnalyticsEligibleVendors v ON v.VendorKind=5 AND v.VendorId=r.PansionId
    UNION ALL
    SELECT CAST('SchoolReserve' AS varchar(32)) AS CallbackType, CONVERT(varchar(40),r.Id) AS TargetId,
        CAST('school' AS varchar(16)) AS VendorKind, c.SchoolId AS VendorId, r.SchoolCourseId AS ServiceId,
        r.BookerId AS UserId, r.IsCancel AS IsCancelled,
        CAST(r.DoneDate AT TIME ZONE 'Iran Standard Time' AT TIME ZONE 'UTC' AS datetime2) AS CompletedAt,
        CAST(r.CancelDate AT TIME ZONE 'Iran Standard Time' AT TIME ZONE 'UTC' AS datetime2) AS CancelledAt
    FROM dbo.SchoolReserves r JOIN dbo.SchoolCourses c ON c.Id=r.SchoolCourseId
    JOIN tarantula.AnalyticsEligibleVendors v ON v.VendorKind=6 AND v.VendorId=c.SchoolId
), eligible_orders AS (
    SELECT o.Id, o.UserId,
        CAST(o.UserReceivedDate AT TIME ZONE 'Iran Standard Time' AT TIME ZONE 'UTC' AS datetime2) AS CompletedAt,
        CAST(o.CancelledDate AT TIME ZONE 'Iran Standard Time' AT TIME ZONE 'UTC' AS datetime2) AS CancelledAt,
        CASE WHEN o.CancelledDate IS NOT NULL OR EXISTS(SELECT 1 FROM dbo.Codes state WHERE state.Id=o.ProductOrderStateId AND state.Label='ProductOrderState_Canceled') THEN 1 ELSE 0 END AS IsCancelled,
        CASE WHEN (SELECT COUNT(DISTINCT os.StoreId) FROM dbo.ProductOrderStores os WHERE os.ProductOrderId=o.Id)=1
            THEN (SELECT MIN(os.StoreId) FROM dbo.ProductOrderStores os WHERE os.ProductOrderId=o.Id) END AS VendorId
    FROM dbo.ProductOrders o
    WHERE EXISTS(SELECT 1 FROM dbo.ProductOrderStores os WHERE os.ProductOrderId=o.Id)
        AND NOT EXISTS(SELECT 1 FROM dbo.ProductOrderStores os WHERE os.ProductOrderId=o.Id
            AND NOT EXISTS(SELECT 1 FROM tarantula.AnalyticsEligibleVendors v WHERE v.VendorKind=1 AND v.VendorId=os.StoreId))
), credits AS (
    SELECT w.Id,w.Name,w.UserId,w.Amount FROM dbo.Wallets w
    WHERE w.IsIncrease=1 AND w.Painding=0 AND w.Deleted=0
        AND (w.Name LIKE N'OrderCancelRefund:%' OR w.Name LIKE N'OrderItemRefund:%')
), resolved_refunds AS (
    SELECT w.Id,w.Amount,o.Id AS OrderId FROM credits w
    JOIN eligible_orders o ON w.Name=CONCAT(N'OrderCancelRefund:',o.Id) AND w.UserId=o.UserId
    UNION ALL
    SELECT w.Id,w.Amount,o.Id FROM credits w
    CROSS APPLY(SELECT SUBSTRING(w.Name,LEN(N'OrderItemRefund:')+1,4000) AS reference) raw
    CROSS APPLY(SELECT CHARINDEX(':',raw.reference) AS divider) d
    JOIN dbo.ProductOrderItems line ON line.Id=TRY_CONVERT(bigint,LEFT(raw.reference,CASE WHEN d.divider>0 THEN d.divider-1 ELSE 0 END))
    JOIN dbo.ProductOrderStores os ON os.Id=line.ProductOrderStoreId
    JOIN eligible_orders o ON o.Id=os.ProductOrderId AND o.UserId=w.UserId
    CROSS APPLY(SELECT TRY_CONVERT(int,SUBSTRING(raw.reference,d.divider+1,4000)) AS new_count) quantity
    WHERE w.Name=CONCAT(N'OrderItemRefund:',line.Id,':',quantity.new_count) AND d.divider>1 AND quantity.new_count>=0
), refunds AS (
    SELECT OrderId,SUM(CAST(Amount AS decimal(19,4))) AS Amount FROM resolved_refunds GROUP BY OrderId
), booking_refund_credits AS (
    /* The approved request is an obligation until WalletId resolves to a committed same-User credit.
       Its SourceKey/Amount must match; pending/rejected/withdrawn requests do not reduce revenue. */
    SELECT DISTINCT r.CallbackType,r.TargetId,w.Id AS WalletId,CAST(w.Amount AS decimal(19,4)) AS Amount
    FROM reserve_targets r
    JOIN tarantula.MarketingBookingRefundRequests request ON request.Kind=r.VendorKind
        AND CONVERT(varchar(40),request.ReserveId)=r.TargetId AND request.UserId=r.UserId
    JOIN dbo.Wallets w ON w.Id=request.WalletId AND w.UserId=r.UserId AND w.Name=request.SourceKey
        AND ABS(w.Amount-request.Amount)<=0.01
    WHERE request.Status='approved' AND w.IsIncrease=1 AND w.Painding=0 AND w.Deleted=0
        AND (request.SourceKey=CONCAT(r.CallbackType,'Refund:',r.TargetId)
            OR r.CallbackType='ClinicReserve' AND request.SourceKey LIKE 'ClinicPackageRefund:%'
            OR request.SourceKey LIKE CONCAT('VenuePackageRefund:',r.VendorKind,':%'))
    UNION
    /* Legacy committed credits are still financial facts. Exact names and same payer are mandatory. */
    SELECT r.CallbackType,r.TargetId,w.Id,CAST(w.Amount AS decimal(19,4))
    FROM reserve_targets r JOIN dbo.Wallets w ON w.UserId=r.UserId
        AND w.Name=CONCAT(r.CallbackType,'Refund:',r.TargetId)
    WHERE w.IsIncrease=1 AND w.Painding=0 AND w.Deleted=0
        AND NOT EXISTS(SELECT 1 FROM tarantula.MarketingBookingRefundRequests request WHERE request.WalletId=w.Id)
    UNION
    /* Legacy clinic package credits survive without workflow requests; resolve exact immutable item ownership. */
    SELECT r.CallbackType,r.TargetId,w.Id,CAST(w.Amount AS decimal(19,4))
    FROM reserve_targets r JOIN dbo.ClinicReserveItems item ON r.CallbackType='ClinicReserve'
        AND CONVERT(varchar(40),item.ClinicReserveId)=r.TargetId
    JOIN dbo.Wallets w ON w.UserId=r.UserId AND w.Name=CONCAT('ClinicPackageRefund:',item.Id)
    WHERE w.IsIncrease=1 AND w.Painding=0 AND w.Deleted=0
        AND NOT EXISTS(SELECT 1 FROM tarantula.MarketingBookingRefundRequests request WHERE request.WalletId=w.Id)
), ambiguous_legacy_refund_users AS (
    /* Removed generic VenuePackage items cannot always be resolved. Suppress affected payer amounts instead of guessing. */
    SELECT DISTINCT w.UserId FROM dbo.Wallets w
    WHERE w.IsIncrease=1 AND w.Painding=0 AND w.Deleted=0
        AND (w.Name LIKE 'VenuePackageRefund:%' OR w.Name LIKE 'ClinicPackageRefund:%')
        AND NOT EXISTS(SELECT 1 FROM booking_refund_credits known WHERE known.WalletId=w.Id)
), booking_refunds AS (
    SELECT CallbackType,TargetId,SUM(Amount) AS Amount FROM booking_refund_credits GROUP BY CallbackType,TargetId
), supported_payment_history AS (
    /* Customer-first history must not depend on today's activation/identity approval of a Vendor. */
    SELECT p.UserId,
        MIN(CASE WHEN p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus='APPLIED' THEN p.AppliedDate END) AS FirstObservedPaidAt,
        MAX(CASE WHEN p.IsSuccess=1 AND (p.GatewayStatus IS NULL OR p.GatewayStatus NOT LIKE 'TEST[_]%')
            AND (p.AppliedDate IS NULL OR p.GatewayStatus IS NULL OR p.GatewayStatus<>'APPLIED') THEN 1 ELSE 0 END) AS HasUnknownPayment
    FROM dbo.Payments p
    WHERE p.ProductOrderId IS NOT NULL OR p.CallBackTypeLabel IN ('ClinicReserve','GroomerReserve','CoachReserve','PansionReserve','SchoolReserve')
    GROUP BY p.UserId
), legacy_paid_targets AS (
    SELECT o.UserId FROM dbo.ProductOrders o WHERE o.IsPaid=1
        AND NOT EXISTS(SELECT 1 FROM dbo.Payments p WHERE p.ProductOrderId=o.Id AND p.UserId=o.UserId
            AND p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus='APPLIED')
    UNION SELECT r.BookerId FROM dbo.ClinicReserves r WHERE r.IsReserved=1
        AND NOT EXISTS(SELECT 1 FROM dbo.Payments p WHERE p.CallBackTypeLabel='ClinicReserve' AND p.CallBackId=CONVERT(varchar(40),r.Id)
            AND p.UserId=r.BookerId AND p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus='APPLIED')
    UNION SELECT r.BookerId FROM dbo.GroomerReserves r WHERE r.IsReserved=1
        AND NOT EXISTS(SELECT 1 FROM dbo.Payments p WHERE p.CallBackTypeLabel='GroomerReserve' AND p.CallBackId=CONVERT(varchar(40),r.Id)
            AND p.UserId=r.BookerId AND p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus='APPLIED')
    UNION SELECT r.BookerId FROM dbo.CoachReserves r WHERE r.IsReserved=1
        AND NOT EXISTS(SELECT 1 FROM dbo.Payments p WHERE p.CallBackTypeLabel='CoachReserve' AND p.CallBackId=CONVERT(varchar(40),r.Id)
            AND p.UserId=r.BookerId AND p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus='APPLIED')
    UNION SELECT r.BookerId FROM dbo.PansionReserves r WHERE r.IsReserved=1
        AND NOT EXISTS(SELECT 1 FROM dbo.Payments p WHERE p.CallBackTypeLabel='PansionReserve' AND p.CallBackId=CONVERT(varchar(40),r.Id)
            AND p.UserId=r.BookerId AND p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus='APPLIED')
    UNION SELECT r.BookerId FROM dbo.SchoolReserves r WHERE r.IsReserved=1
        AND NOT EXISTS(SELECT 1 FROM dbo.Payments p WHERE p.CallBackTypeLabel='SchoolReserve' AND p.CallBackId=CONVERT(varchar(40),r.Id)
            AND p.UserId=r.BookerId AND p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus='APPLIED')
), applied AS (
    SELECT p.* FROM dbo.Payments p
    WHERE p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus='APPLIED'
), targets AS (
    SELECT CONCAT('purchase:',o.Id) AS ConversionId, CAST('purchase' AS varchar(16)) AS ConversionType,
        p.Id AS PaymentId,p.AppliedDate AS PaidAt,p.UserId,CAST('store' AS varchar(16)) AS VendorKind,
        o.VendorId,CAST(NULL AS bigint) AS ServiceId,
        CASE WHEN o.IsCancelled=1 THEN 'cancelled' WHEN COALESCE(f.Amount,0)>0 THEN 'refunded'
            WHEN o.CompletedAt IS NOT NULL THEN 'completed' ELSE 'paid' END AS Status,
        o.CompletedAt,o.CancelledAt,
        CASE WHEN p.GrossAmount>0 AND ABS(p.GrossAmount-p.RebateAmount-p.WalletAmount-p.Amount)<=0.01
            THEN CAST(p.GrossAmount AS decimal(19,4)) END AS Gross,
        CASE WHEN p.GrossAmount>0 AND ABS(p.GrossAmount-p.RebateAmount-p.WalletAmount-p.Amount)<=0.01
            THEN CAST(p.RebateAmount AS decimal(19,4)) END AS Discount,
        COALESCE(f.Amount,CAST(0 AS decimal(19,4))) AS Refund,
        CAST(p.Amount+p.WalletAmount AS decimal(19,4))-COALESCE(f.Amount,0) AS NetRevenue,
        CAST(NULL AS decimal(19,4)) AS VendorShare,
        ROW_NUMBER() OVER(PARTITION BY o.Id ORDER BY p.AppliedDate,p.Id) AS AttemptNumber,
        COUNT_BIG(*) OVER(PARTITION BY o.Id) AS AppliedPaymentCount
    FROM applied p JOIN eligible_orders o ON o.Id=p.ProductOrderId AND o.UserId=p.UserId
    LEFT JOIN refunds f ON f.OrderId=o.Id
    UNION ALL
    SELECT CONCAT('booking:',r.CallbackType,':',r.TargetId), 'booking_paid',p.Id,p.AppliedDate,p.UserId,
        r.VendorKind,r.VendorId,r.ServiceId,
        CASE WHEN r.IsCancelled=1 THEN 'cancelled' WHEN r.CompletedAt IS NOT NULL THEN 'completed' ELSE 'paid' END,
        r.CompletedAt,r.CancelledAt,
        CASE WHEN p.GrossAmount>0 AND ABS(p.GrossAmount-p.RebateAmount-p.WalletAmount-p.Amount)<=0.01
            THEN CAST(p.GrossAmount AS decimal(19,4)) END,
        CASE WHEN p.GrossAmount>0 AND ABS(p.GrossAmount-p.RebateAmount-p.WalletAmount-p.Amount)<=0.01
            THEN CAST(p.RebateAmount AS decimal(19,4)) END,
        COALESCE(refund.Amount,CAST(0 AS decimal(19,4))),
        CAST(p.Amount+p.WalletAmount AS decimal(19,4))-COALESCE(refund.Amount,0),
        CAST(NULL AS decimal(19,4)),
        ROW_NUMBER() OVER(PARTITION BY r.CallbackType,r.TargetId ORDER BY p.AppliedDate,p.Id),
        COUNT_BIG(*) OVER(PARTITION BY r.CallbackType,r.TargetId)
    FROM applied p JOIN reserve_targets r ON r.CallbackType=p.CallBackTypeLabel
        AND r.TargetId=p.CallBackId AND r.UserId=p.UserId
    LEFT JOIN booking_refunds refund ON refund.CallbackType=r.CallbackType AND refund.TargetId=r.TargetId
), unique_targets AS (
    SELECT * FROM targets WHERE AttemptNumber=1
)
SELECT t.ConversionId,t.ConversionType,t.PaymentId,t.PaidAt,t.UserId,t.VendorKind,t.VendorId,t.ServiceId,t.Status,
    CompletedAt,CancelledAt,
    CASE WHEN AppliedPaymentCount=1 THEN Gross END AS Gross,
    CASE WHEN AppliedPaymentCount=1 THEN Discount END AS Discount,
    CASE WHEN t.ConversionType='booking_paid' AND (capability.BookingRefundWorkflowAvailable=0
        OR EXISTS(SELECT 1 FROM ambiguous_legacy_refund_users unresolved WHERE unresolved.UserId=t.UserId))
        THEN NULL ELSE Refund END AS Refund,
    CASE WHEN AppliedPaymentCount=1 AND (t.ConversionType<>'booking_paid' OR
        (capability.BookingRefundWorkflowAvailable=1
        AND NOT EXISTS(SELECT 1 FROM ambiguous_legacy_refund_users unresolved WHERE unresolved.UserId=t.UserId)
        AND NOT EXISTS(SELECT 1 FROM dbo.Wallets restored WHERE t.VendorKind='clinic' AND restored.UserId=t.UserId
            AND restored.Deleted=0 AND restored.Painding=0 AND restored.IsIncrease=0
            AND restored.Name LIKE CONCAT('ClinicDepositRestore:',SUBSTRING(t.ConversionId,LEN('booking:ClinicReserve:')+1,4000),':%'))))
        THEN NetRevenue END AS NetRevenue,
    VendorShare,
    CASE WHEN COALESCE((SELECT TRY_CONVERT(bit, value) FROM sys.extended_properties WHERE class=3 AND major_id=SCHEMA_ID(N'tarantula') AND minor_id=0 AND name=N'MarketingLifetimeHistoryVerified'),CONVERT(bit,0))=1 AND history.HasUnknownPayment=0 AND NOT EXISTS(SELECT 1 FROM legacy_paid_targets legacy WHERE legacy.UserId=t.UserId)
        THEN history.FirstObservedPaidAt END AS FirstPaidAt,
    city.Name AS City,
    context.SessionId,context.AnonymousId,
    CASE WHEN t.ConversionType='purchase' THEN SUBSTRING(t.ConversionId,LEN('purchase:')+1,4000) END AS OrderId,
    CASE WHEN t.ConversionType='booking_paid' THEN SUBSTRING(t.ConversionId,LEN('booking:')+1,4000) END AS BookingId,
    history.FirstObservedPaidAt
FROM unique_targets t
CROSS JOIN tarantula.MarketingFinancialCapabilities capability
LEFT JOIN supported_payment_history history ON history.UserId=t.UserId
LEFT JOIN tarantula.MarketingPaymentContexts context ON context.PaymentId=t.PaymentId AND context.Consent IN (2,3)
LEFT JOIN tarantula.Vendors vendor ON vendor.VendorId=t.VendorId
    AND vendor.VendorKind=CASE t.VendorKind WHEN 'store' THEN 1 WHEN 'clinic' THEN 2 WHEN 'groomer' THEN 3
        WHEN 'coach' THEN 4 WHEN 'pansion' THEN 5 WHEN 'school' THEN 6 END
LEFT JOIN tarantula.Cities city ON city.CityId=vendor.CityId;
GO
