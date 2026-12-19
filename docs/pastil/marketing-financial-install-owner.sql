/* REVIEWED OWNER INSTALLER DRAFT — NOT EXECUTED BY THE ASSISTANT.
   Repeatable, one transaction, metadata/read-only identity checks before commit.
   Alters ONLY the four additive marketing views, never existing data/tables/users/grants/config.
   Fails closed on missing migrations/columns or unsafe/missing reader rights. No GRANT/REVOKE/DENY.
   Review query plans on the reporting copy before enabling broad historical use. */
SET NOCOUNT ON;
SET XACT_ABORT ON;
DECLARE @Reader sysname=N'tarantula_reader';
IF SCHEMA_ID(N'tarantula') IS NULL THROW 51001,'marketing_schema_missing',1;
IF DATABASE_PRINCIPAL_ID(@Reader) IS NULL THROW 51003,'marketing_reader_missing',1;
DECLARE @Required TABLE(ObjectName nvarchar(256),ColumnName sysname);
INSERT @Required VALUES (N'dbo.Payments',N'Id'),(N'dbo.Payments',N'UserId'),(N'dbo.Payments',N'ProductOrderId'),(N'dbo.Payments',N'IsSuccess'),(N'dbo.Payments',N'AppliedDate'),(N'dbo.Payments',N'GatewayStatus'),(N'dbo.Payments',N'Amount'),(N'dbo.Payments',N'WalletAmount'),(N'dbo.Payments',N'GrossAmount'),(N'dbo.Payments',N'RebateAmount'),(N'dbo.Payments',N'CallBackTypeLabel'),(N'dbo.Payments',N'CallBackId'),(N'dbo.ProductOrders',N'Id'),(N'dbo.ProductOrders',N'UserId'),(N'dbo.ProductOrders',N'IsPaid'),(N'dbo.ProductOrders',N'ProductOrderStateId'),(N'dbo.ProductOrders',N'UserReceivedDate'),(N'dbo.ProductOrders',N'CancelledDate'),(N'dbo.ProductOrderStores',N'Id'),(N'dbo.ProductOrderStores',N'ProductOrderId'),(N'dbo.ProductOrderStores',N'StoreId'),(N'dbo.ProductOrderItems',N'Id'),(N'dbo.ProductOrderItems',N'ProductOrderStoreId'),(N'dbo.Wallets',N'Id'),(N'dbo.Wallets',N'Name'),(N'dbo.Wallets',N'UserId'),(N'dbo.Wallets',N'Amount'),(N'dbo.Wallets',N'IsIncrease'),(N'dbo.Wallets',N'Painding'),(N'dbo.Wallets',N'Deleted'),(N'dbo.ClinicReserves',N'Id'),(N'dbo.ClinicReserves',N'ClinicId'),(N'dbo.ClinicReserves',N'ClinicServiceId'),(N'dbo.ClinicReserves',N'BookerId'),(N'dbo.ClinicReserves',N'IsCancel'),(N'dbo.ClinicReserves',N'DoneDate'),(N'dbo.ClinicReserves',N'CancelDate'),(N'dbo.ClinicReserves',N'IsReserved'),(N'dbo.GroomerReserves',N'Id'),(N'dbo.GroomerReserves',N'GroomerId'),(N'dbo.GroomerReserves',N'GroomerServiceId'),(N'dbo.GroomerReserves',N'BookerId'),(N'dbo.GroomerReserves',N'IsCancel'),(N'dbo.GroomerReserves',N'DoneDate'),(N'dbo.GroomerReserves',N'CancelDate'),(N'dbo.GroomerReserves',N'IsReserved'),(N'dbo.CoachReserves',N'Id'),(N'dbo.CoachReserves',N'CoachId'),(N'dbo.CoachReserves',N'CoachServiceId'),(N'dbo.CoachReserves',N'BookerId'),(N'dbo.CoachReserves',N'IsCancel'),(N'dbo.CoachReserves',N'DoneDate'),(N'dbo.CoachReserves',N'CancelDate'),(N'dbo.CoachReserves',N'IsReserved'),(N'dbo.PansionReserves',N'Id'),(N'dbo.PansionReserves',N'PansionId'),(N'dbo.PansionReserves',N'BookerId'),(N'dbo.PansionReserves',N'IsCancel'),(N'dbo.PansionReserves',N'DoneDate'),(N'dbo.PansionReserves',N'CancelDate'),(N'dbo.PansionReserves',N'IsReserved'),(N'dbo.SchoolReserves',N'Id'),(N'dbo.SchoolReserves',N'SchoolCourseId'),(N'dbo.SchoolReserves',N'BookerId'),(N'dbo.SchoolReserves',N'IsCancel'),(N'dbo.SchoolReserves',N'DoneDate'),(N'dbo.SchoolReserves',N'CancelDate'),(N'dbo.SchoolReserves',N'IsReserved'),(N'dbo.SchoolCourses',N'Id'),(N'dbo.SchoolCourses',N'SchoolId'),(N'dbo.Codes',N'Id'),(N'dbo.Codes',N'Label'),(N'tarantula.AnalyticsEligibleVendors',N'VendorKind'),(N'tarantula.AnalyticsEligibleVendors',N'VendorId'),(N'tarantula.Vendors',N'VendorKind'),(N'tarantula.Vendors',N'VendorId'),(N'tarantula.Vendors',N'CityId'),(N'tarantula.Cities',N'CityId'),(N'tarantula.Cities',N'Name'),(N'dbo.ClinicReserveItems',N'Id'),(N'dbo.ClinicReserveItems',N'ClinicReserveId');
IF OBJECT_ID(N'dbo.PaymentAnalyticsContexts',N'U') IS NOT NULL
    INSERT @Required VALUES (N'dbo.PaymentAnalyticsContexts',N'PaymentId'),(N'dbo.PaymentAnalyticsContexts',N'SessionId'),(N'dbo.PaymentAnalyticsContexts',N'AnonymousId'),(N'dbo.PaymentAnalyticsContexts',N'Consent'),(N'dbo.PaymentAnalyticsContexts',N'ObservedAtUtc'),(N'dbo.PaymentAnalyticsContexts',N'CapturedAtUtc');
IF OBJECT_ID(N'dbo.ReservationRefundRequests',N'U') IS NOT NULL
    INSERT @Required VALUES (N'dbo.ReservationRefundRequests',N'Kind'),(N'dbo.ReservationRefundRequests',N'ReserveId'),(N'dbo.ReservationRefundRequests',N'UserId'),(N'dbo.ReservationRefundRequests',N'SourceKey'),(N'dbo.ReservationRefundRequests',N'WalletId'),(N'dbo.ReservationRefundRequests',N'Status'),(N'dbo.ReservationRefundRequests',N'Amount');
SELECT r.ObjectName,r.ColumnName AS MissingColumn FROM @Required r
WHERE NOT EXISTS(SELECT 1 FROM sys.columns c WHERE c.object_id=OBJECT_ID(r.ObjectName) AND c.name=r.ColumnName);
IF EXISTS(SELECT 1 FROM @Required r WHERE NOT EXISTS(SELECT 1 FROM sys.columns c
    WHERE c.object_id=OBJECT_ID(r.ObjectName) AND c.name=r.ColumnName))
    THROW 51001,'marketing_prerequisite_schema_missing',1;
IF OBJECT_ID(N'dbo.PaymentAnalyticsContexts',N'U') IS NOT NULL
BEGIN
    /* Reject type coercion that could turn different string IDs into one numeric PaymentId. */
    IF EXISTS(SELECT 1 FROM (VALUES (N'PaymentId',N'bigint',8),(N'SessionId',N'varchar',34),
        (N'AnonymousId',N'varchar',34),(N'Consent',N'tinyint',1),(N'ObservedAtUtc',N'datetime2',0),
        (N'CapturedAtUtc',N'datetime2',0)) expected(Name,TypeName,ByteLength)
        LEFT JOIN sys.columns c ON c.object_id=OBJECT_ID(N'dbo.PaymentAnalyticsContexts') AND c.name=expected.Name
        LEFT JOIN sys.types type ON type.user_type_id=c.user_type_id
        WHERE c.column_id IS NULL OR type.name<>expected.TypeName OR c.is_nullable=1
            OR expected.ByteLength>0 AND c.max_length<>expected.ByteLength)
        THROW 51006,'marketing_context_schema_incompatible',1;
    /* An unfiltered unique index/PK on precisely PaymentId is required; no arbitrary row assignment. */
    IF NOT EXISTS(SELECT 1 FROM sys.indexes i WHERE i.object_id=OBJECT_ID(N'dbo.PaymentAnalyticsContexts')
        AND i.is_unique=1 AND i.is_disabled=0 AND i.is_hypothetical=0 AND i.has_filter=0
        AND (SELECT COUNT(*) FROM sys.index_columns k WHERE k.object_id=i.object_id AND k.index_id=i.index_id AND k.key_ordinal>0)=1
        AND EXISTS(SELECT 1 FROM sys.index_columns k JOIN sys.columns c ON c.object_id=k.object_id AND c.column_id=k.column_id
            WHERE k.object_id=i.object_id AND k.index_id=i.index_id AND k.key_ordinal=1 AND c.name=N'PaymentId'))
        THROW 51006,'marketing_context_payment_unique_required',1;
    IF EXISTS(SELECT PaymentId FROM dbo.PaymentAnalyticsContexts GROUP BY PaymentId HAVING COUNT_BIG(*)>1)
        THROW 51006,'marketing_context_payment_ambiguous',1;
END;
DECLARE @Impersonated bit=0;
BEGIN TRY
    BEGIN TRANSACTION;
    IF OBJECT_ID(N'dbo.PaymentAnalyticsContexts',N'U') IS NULL
        EXEC sys.sp_executesql N'CREATE OR ALTER VIEW tarantula.MarketingPaymentContexts AS
SELECT CAST(NULL AS bigint) AS PaymentId,CAST(NULL AS varchar(34)) AS SessionId,
    CAST(NULL AS varchar(34)) AS AnonymousId,CAST(NULL AS tinyint) AS Consent WHERE 1=0;';
    ELSE EXEC sys.sp_executesql N'CREATE OR ALTER VIEW tarantula.MarketingPaymentContexts AS
SELECT context.PaymentId,context.SessionId,context.AnonymousId,context.Consent FROM dbo.PaymentAnalyticsContexts context
WHERE context.Consent IN (2,3) AND LEN(context.SessionId)=34 AND LEN(context.AnonymousId)=34
    AND LEFT(context.SessionId,2) COLLATE Latin1_General_100_BIN2=''s_''
    AND LEFT(context.AnonymousId,2) COLLATE Latin1_General_100_BIN2=''a_''
    AND SUBSTRING(context.SessionId,3,32) COLLATE Latin1_General_100_BIN2 NOT LIKE ''%[^0-9a-f]%''
    AND SUBSTRING(context.AnonymousId,3,32) COLLATE Latin1_General_100_BIN2 NOT LIKE ''%[^0-9a-f]%''
    AND SUBSTRING(context.SessionId,3,32)<>REPLICATE(''0'',32) AND SUBSTRING(context.AnonymousId,3,32)<>REPLICATE(''0'',32)
    AND context.ObservedAtUtc>=DATEADD(minute,-30,context.CapturedAtUtc)
    AND context.ObservedAtUtc<=DATEADD(second,60,context.CapturedAtUtc)
    AND (SELECT COUNT_BIG(*) FROM dbo.PaymentAnalyticsContexts duplicate WHERE duplicate.PaymentId=context.PaymentId)=1;';
    IF OBJECT_ID(N'dbo.ReservationRefundRequests',N'U') IS NULL
        EXEC sys.sp_executesql N'CREATE OR ALTER VIEW tarantula.MarketingBookingRefundRequests AS
SELECT CAST(NULL AS varchar(16)) AS Kind,CAST(NULL AS bigint) AS ReserveId,CAST(NULL AS bigint) AS UserId,
    CAST(NULL AS nvarchar(450)) AS SourceKey,CAST(NULL AS bigint) AS WalletId,CAST(NULL AS varchar(32)) AS Status,
    CAST(NULL AS float) AS Amount WHERE 1=0;';
    ELSE EXEC sys.sp_executesql N'CREATE OR ALTER VIEW tarantula.MarketingBookingRefundRequests AS
SELECT Kind,ReserveId,UserId,SourceKey,WalletId,Status,Amount FROM dbo.ReservationRefundRequests;';
    DECLARE @Capabilities nvarchar(max)=N'CREATE OR ALTER VIEW tarantula.MarketingFinancialCapabilities AS SELECT CAST('
        +CASE WHEN OBJECT_ID(N'dbo.PaymentAnalyticsContexts',N'U') IS NULL THEN N'0' ELSE N'1' END
        +N' AS bit) AS PaymentContextTablePresent,CAST('
        +CASE WHEN OBJECT_ID(N'dbo.ReservationRefundRequests',N'U') IS NULL THEN N'0' ELSE N'1' END
        +N' AS bit) AS BookingRefundWorkflowAvailable,CAST(2 AS int) AS SchemaVersion;';
    EXEC sys.sp_executesql @Capabilities;
    EXEC sys.sp_executesql N'/* DRAFT FOR DATABASE OWNER REVIEW ONLY. Never executed by this implementation.
   Optional additive view on a read-only replica. Requires AnalyticsEligibleVendors.
   Does not alter tables, users, grants, flags, existing views or data.
   Payment.AppliedDate is UTC; venue/order lifecycle dates are Iran local wall time.
   Strict APPLIED excludes TEST_APPLIED and unverified legacy success states.
   Money is IRT (toman). Gross/discount are the payment''s online payable snapshot,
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
    SELECT CAST(''ClinicReserve'' AS varchar(32)) AS CallbackType, CONVERT(varchar(40),r.Id) AS TargetId,
        CAST(''clinic'' AS varchar(16)) AS VendorKind, r.ClinicId AS VendorId, r.ClinicServiceId AS ServiceId,
        r.BookerId AS UserId, r.IsCancel AS IsCancelled,
        CAST(r.DoneDate AT TIME ZONE ''Iran Standard Time'' AT TIME ZONE ''UTC'' AS datetime2) AS CompletedAt,
        CAST(r.CancelDate AT TIME ZONE ''Iran Standard Time'' AT TIME ZONE ''UTC'' AS datetime2) AS CancelledAt
    FROM dbo.ClinicReserves r
    JOIN tarantula.AnalyticsEligibleVendors v ON v.VendorKind=2 AND v.VendorId=r.ClinicId
    UNION ALL
    SELECT CAST(''GroomerReserve'' AS varchar(32)) AS CallbackType, CONVERT(varchar(40),r.Id) AS TargetId,
        CAST(''groomer'' AS varchar(16)) AS VendorKind, r.GroomerId AS VendorId, r.GroomerServiceId AS ServiceId,
        r.BookerId AS UserId, r.IsCancel AS IsCancelled,
        CAST(r.DoneDate AT TIME ZONE ''Iran Standard Time'' AT TIME ZONE ''UTC'' AS datetime2) AS CompletedAt,
        CAST(r.CancelDate AT TIME ZONE ''Iran Standard Time'' AT TIME ZONE ''UTC'' AS datetime2) AS CancelledAt
    FROM dbo.GroomerReserves r
    JOIN tarantula.AnalyticsEligibleVendors v ON v.VendorKind=3 AND v.VendorId=r.GroomerId
    UNION ALL
    SELECT CAST(''CoachReserve'' AS varchar(32)) AS CallbackType, CONVERT(varchar(40),r.Id) AS TargetId,
        CAST(''coach'' AS varchar(16)) AS VendorKind, r.CoachId AS VendorId, r.CoachServiceId AS ServiceId,
        r.BookerId AS UserId, r.IsCancel AS IsCancelled,
        CAST(r.DoneDate AT TIME ZONE ''Iran Standard Time'' AT TIME ZONE ''UTC'' AS datetime2) AS CompletedAt,
        CAST(r.CancelDate AT TIME ZONE ''Iran Standard Time'' AT TIME ZONE ''UTC'' AS datetime2) AS CancelledAt
    FROM dbo.CoachReserves r
    JOIN tarantula.AnalyticsEligibleVendors v ON v.VendorKind=4 AND v.VendorId=r.CoachId
    UNION ALL
    SELECT CAST(''PansionReserve'' AS varchar(32)) AS CallbackType, CONVERT(varchar(40),r.Id) AS TargetId,
        CAST(''pansion'' AS varchar(16)) AS VendorKind, r.PansionId AS VendorId, NULL AS ServiceId,
        r.BookerId AS UserId, r.IsCancel AS IsCancelled,
        CAST(r.DoneDate AT TIME ZONE ''Iran Standard Time'' AT TIME ZONE ''UTC'' AS datetime2) AS CompletedAt,
        CAST(r.CancelDate AT TIME ZONE ''Iran Standard Time'' AT TIME ZONE ''UTC'' AS datetime2) AS CancelledAt
    FROM dbo.PansionReserves r
    JOIN tarantula.AnalyticsEligibleVendors v ON v.VendorKind=5 AND v.VendorId=r.PansionId
    UNION ALL
    SELECT CAST(''SchoolReserve'' AS varchar(32)) AS CallbackType, CONVERT(varchar(40),r.Id) AS TargetId,
        CAST(''school'' AS varchar(16)) AS VendorKind, c.SchoolId AS VendorId, r.SchoolCourseId AS ServiceId,
        r.BookerId AS UserId, r.IsCancel AS IsCancelled,
        CAST(r.DoneDate AT TIME ZONE ''Iran Standard Time'' AT TIME ZONE ''UTC'' AS datetime2) AS CompletedAt,
        CAST(r.CancelDate AT TIME ZONE ''Iran Standard Time'' AT TIME ZONE ''UTC'' AS datetime2) AS CancelledAt
    FROM dbo.SchoolReserves r JOIN dbo.SchoolCourses c ON c.Id=r.SchoolCourseId
    JOIN tarantula.AnalyticsEligibleVendors v ON v.VendorKind=6 AND v.VendorId=c.SchoolId
), eligible_orders AS (
    SELECT o.Id, o.UserId,
        CAST(o.UserReceivedDate AT TIME ZONE ''Iran Standard Time'' AT TIME ZONE ''UTC'' AS datetime2) AS CompletedAt,
        CAST(o.CancelledDate AT TIME ZONE ''Iran Standard Time'' AT TIME ZONE ''UTC'' AS datetime2) AS CancelledAt,
        CASE WHEN o.CancelledDate IS NOT NULL OR EXISTS(SELECT 1 FROM dbo.Codes state WHERE state.Id=o.ProductOrderStateId AND state.Label=''ProductOrderState_Canceled'') THEN 1 ELSE 0 END AS IsCancelled,
        CASE WHEN (SELECT COUNT(DISTINCT os.StoreId) FROM dbo.ProductOrderStores os WHERE os.ProductOrderId=o.Id)=1
            THEN (SELECT MIN(os.StoreId) FROM dbo.ProductOrderStores os WHERE os.ProductOrderId=o.Id) END AS VendorId
    FROM dbo.ProductOrders o
    WHERE EXISTS(SELECT 1 FROM dbo.ProductOrderStores os WHERE os.ProductOrderId=o.Id)
        AND NOT EXISTS(SELECT 1 FROM dbo.ProductOrderStores os WHERE os.ProductOrderId=o.Id
            AND NOT EXISTS(SELECT 1 FROM tarantula.AnalyticsEligibleVendors v WHERE v.VendorKind=1 AND v.VendorId=os.StoreId))
), credits AS (
    SELECT w.Id,w.Name,w.UserId,w.Amount FROM dbo.Wallets w
    WHERE w.IsIncrease=1 AND w.Painding=0 AND w.Deleted=0
        AND (w.Name LIKE N''OrderCancelRefund:%'' OR w.Name LIKE N''OrderItemRefund:%'')
), resolved_refunds AS (
    SELECT w.Id,w.Amount,o.Id AS OrderId FROM credits w
    JOIN eligible_orders o ON w.Name=CONCAT(N''OrderCancelRefund:'',o.Id) AND w.UserId=o.UserId
    UNION ALL
    SELECT w.Id,w.Amount,o.Id FROM credits w
    CROSS APPLY(SELECT SUBSTRING(w.Name,LEN(N''OrderItemRefund:'')+1,4000) AS reference) raw
    CROSS APPLY(SELECT CHARINDEX('':'',raw.reference) AS divider) d
    JOIN dbo.ProductOrderItems line ON line.Id=TRY_CONVERT(bigint,LEFT(raw.reference,CASE WHEN d.divider>0 THEN d.divider-1 ELSE 0 END))
    JOIN dbo.ProductOrderStores os ON os.Id=line.ProductOrderStoreId
    JOIN eligible_orders o ON o.Id=os.ProductOrderId AND o.UserId=w.UserId
    CROSS APPLY(SELECT TRY_CONVERT(int,SUBSTRING(raw.reference,d.divider+1,4000)) AS new_count) quantity
    WHERE w.Name=CONCAT(N''OrderItemRefund:'',line.Id,'':'',quantity.new_count) AND d.divider>1 AND quantity.new_count>=0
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
    WHERE request.Status=''approved'' AND w.IsIncrease=1 AND w.Painding=0 AND w.Deleted=0
        AND (request.SourceKey=CONCAT(r.CallbackType,''Refund:'',r.TargetId)
            OR r.CallbackType=''ClinicReserve'' AND request.SourceKey LIKE ''ClinicPackageRefund:%''
            OR request.SourceKey LIKE CONCAT(''VenuePackageRefund:'',r.VendorKind,'':%''))
    UNION
    /* Legacy committed credits are still financial facts. Exact names and same payer are mandatory. */
    SELECT r.CallbackType,r.TargetId,w.Id,CAST(w.Amount AS decimal(19,4))
    FROM reserve_targets r JOIN dbo.Wallets w ON w.UserId=r.UserId
        AND w.Name=CONCAT(r.CallbackType,''Refund:'',r.TargetId)
    WHERE w.IsIncrease=1 AND w.Painding=0 AND w.Deleted=0
        AND NOT EXISTS(SELECT 1 FROM tarantula.MarketingBookingRefundRequests request WHERE request.WalletId=w.Id)
    UNION
    /* Legacy clinic package credits survive without workflow requests; resolve exact immutable item ownership. */
    SELECT r.CallbackType,r.TargetId,w.Id,CAST(w.Amount AS decimal(19,4))
    FROM reserve_targets r JOIN dbo.ClinicReserveItems item ON r.CallbackType=''ClinicReserve''
        AND CONVERT(varchar(40),item.ClinicReserveId)=r.TargetId
    JOIN dbo.Wallets w ON w.UserId=r.UserId AND w.Name=CONCAT(''ClinicPackageRefund:'',item.Id)
    WHERE w.IsIncrease=1 AND w.Painding=0 AND w.Deleted=0
        AND NOT EXISTS(SELECT 1 FROM tarantula.MarketingBookingRefundRequests request WHERE request.WalletId=w.Id)
), ambiguous_legacy_refund_users AS (
    /* Removed generic VenuePackage items cannot always be resolved. Suppress affected payer amounts instead of guessing. */
    SELECT DISTINCT w.UserId FROM dbo.Wallets w
    WHERE w.IsIncrease=1 AND w.Painding=0 AND w.Deleted=0
        AND (w.Name LIKE ''VenuePackageRefund:%'' OR w.Name LIKE ''ClinicPackageRefund:%'')
        AND NOT EXISTS(SELECT 1 FROM booking_refund_credits known WHERE known.WalletId=w.Id)
), booking_refunds AS (
    SELECT CallbackType,TargetId,SUM(Amount) AS Amount FROM booking_refund_credits GROUP BY CallbackType,TargetId
), supported_payment_history AS (
    /* Customer-first history must not depend on today''s activation/identity approval of a Vendor. */
    SELECT p.UserId,
        MIN(CASE WHEN p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus=''APPLIED'' THEN p.AppliedDate END) AS FirstObservedPaidAt,
        MAX(CASE WHEN p.IsSuccess=1 AND (p.GatewayStatus IS NULL OR p.GatewayStatus NOT LIKE ''TEST[_]%'')
            AND (p.AppliedDate IS NULL OR p.GatewayStatus IS NULL OR p.GatewayStatus<>''APPLIED'') THEN 1 ELSE 0 END) AS HasUnknownPayment
    FROM dbo.Payments p
    WHERE p.ProductOrderId IS NOT NULL OR p.CallBackTypeLabel IN (''ClinicReserve'',''GroomerReserve'',''CoachReserve'',''PansionReserve'',''SchoolReserve'')
    GROUP BY p.UserId
), legacy_paid_targets AS (
    SELECT o.UserId FROM dbo.ProductOrders o WHERE o.IsPaid=1
        AND NOT EXISTS(SELECT 1 FROM dbo.Payments p WHERE p.ProductOrderId=o.Id AND p.UserId=o.UserId
            AND p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus=''APPLIED'')
    UNION SELECT r.BookerId FROM dbo.ClinicReserves r WHERE r.IsReserved=1
        AND NOT EXISTS(SELECT 1 FROM dbo.Payments p WHERE p.CallBackTypeLabel=''ClinicReserve'' AND p.CallBackId=CONVERT(varchar(40),r.Id)
            AND p.UserId=r.BookerId AND p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus=''APPLIED'')
    UNION SELECT r.BookerId FROM dbo.GroomerReserves r WHERE r.IsReserved=1
        AND NOT EXISTS(SELECT 1 FROM dbo.Payments p WHERE p.CallBackTypeLabel=''GroomerReserve'' AND p.CallBackId=CONVERT(varchar(40),r.Id)
            AND p.UserId=r.BookerId AND p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus=''APPLIED'')
    UNION SELECT r.BookerId FROM dbo.CoachReserves r WHERE r.IsReserved=1
        AND NOT EXISTS(SELECT 1 FROM dbo.Payments p WHERE p.CallBackTypeLabel=''CoachReserve'' AND p.CallBackId=CONVERT(varchar(40),r.Id)
            AND p.UserId=r.BookerId AND p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus=''APPLIED'')
    UNION SELECT r.BookerId FROM dbo.PansionReserves r WHERE r.IsReserved=1
        AND NOT EXISTS(SELECT 1 FROM dbo.Payments p WHERE p.CallBackTypeLabel=''PansionReserve'' AND p.CallBackId=CONVERT(varchar(40),r.Id)
            AND p.UserId=r.BookerId AND p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus=''APPLIED'')
    UNION SELECT r.BookerId FROM dbo.SchoolReserves r WHERE r.IsReserved=1
        AND NOT EXISTS(SELECT 1 FROM dbo.Payments p WHERE p.CallBackTypeLabel=''SchoolReserve'' AND p.CallBackId=CONVERT(varchar(40),r.Id)
            AND p.UserId=r.BookerId AND p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus=''APPLIED'')
), applied AS (
    SELECT p.* FROM dbo.Payments p
    WHERE p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus=''APPLIED''
), targets AS (
    SELECT CONCAT(''purchase:'',o.Id) AS ConversionId, CAST(''purchase'' AS varchar(16)) AS ConversionType,
        p.Id AS PaymentId,p.AppliedDate AS PaidAt,p.UserId,CAST(''store'' AS varchar(16)) AS VendorKind,
        o.VendorId,CAST(NULL AS bigint) AS ServiceId,
        CASE WHEN o.IsCancelled=1 THEN ''cancelled'' WHEN COALESCE(f.Amount,0)>0 THEN ''refunded''
            WHEN o.CompletedAt IS NOT NULL THEN ''completed'' ELSE ''paid'' END AS Status,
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
    SELECT CONCAT(''booking:'',r.CallbackType,'':'',r.TargetId), ''booking_paid'',p.Id,p.AppliedDate,p.UserId,
        r.VendorKind,r.VendorId,r.ServiceId,
        CASE WHEN r.IsCancelled=1 THEN ''cancelled'' WHEN r.CompletedAt IS NOT NULL THEN ''completed'' ELSE ''paid'' END,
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
    CASE WHEN t.ConversionType=''booking_paid'' AND (capability.BookingRefundWorkflowAvailable=0
        OR EXISTS(SELECT 1 FROM ambiguous_legacy_refund_users unresolved WHERE unresolved.UserId=t.UserId))
        THEN NULL ELSE Refund END AS Refund,
    CASE WHEN AppliedPaymentCount=1 AND (t.ConversionType<>''booking_paid'' OR
        (capability.BookingRefundWorkflowAvailable=1
        AND NOT EXISTS(SELECT 1 FROM ambiguous_legacy_refund_users unresolved WHERE unresolved.UserId=t.UserId)
        AND NOT EXISTS(SELECT 1 FROM dbo.Wallets restored WHERE t.VendorKind=''clinic'' AND restored.UserId=t.UserId
            AND restored.Deleted=0 AND restored.Painding=0 AND restored.IsIncrease=0
            AND restored.Name LIKE CONCAT(''ClinicDepositRestore:'',SUBSTRING(t.ConversionId,LEN(''booking:ClinicReserve:'')+1,4000),'':%''))))
        THEN NetRevenue END AS NetRevenue,
    VendorShare,
    CASE WHEN COALESCE((SELECT TRY_CONVERT(bit, value) FROM sys.extended_properties WHERE class=3 AND major_id=SCHEMA_ID(N''tarantula'') AND minor_id=0 AND name=N''MarketingLifetimeHistoryVerified''),CONVERT(bit,0))=1 AND history.HasUnknownPayment=0 AND NOT EXISTS(SELECT 1 FROM legacy_paid_targets legacy WHERE legacy.UserId=t.UserId)
        THEN history.FirstObservedPaidAt END AS FirstPaidAt,
    city.Name AS City,
    context.SessionId,context.AnonymousId,
    CASE WHEN t.ConversionType=''purchase'' THEN SUBSTRING(t.ConversionId,LEN(''purchase:'')+1,4000) END AS OrderId,
    CASE WHEN t.ConversionType=''booking_paid'' THEN SUBSTRING(t.ConversionId,LEN(''booking:'')+1,4000) END AS BookingId,
    history.FirstObservedPaidAt
FROM unique_targets t
CROSS JOIN tarantula.MarketingFinancialCapabilities capability
LEFT JOIN supported_payment_history history ON history.UserId=t.UserId
LEFT JOIN tarantula.MarketingPaymentContexts context ON context.PaymentId=t.PaymentId AND context.Consent IN (2,3)
LEFT JOIN tarantula.Vendors vendor ON vendor.VendorId=t.VendorId
    AND vendor.VendorKind=CASE t.VendorKind WHEN ''store'' THEN 1 WHEN ''clinic'' THEN 2 WHEN ''groomer'' THEN 3
        WHEN ''coach'' THEN 4 WHEN ''pansion'' THEN 5 WHEN ''school'' THEN 6 END
LEFT JOIN tarantula.Cities city ON city.CityId=vendor.CityId;
';
    DECLARE @Columns TABLE(Name sysname NOT NULL PRIMARY KEY);
    INSERT @Columns VALUES (N'ConversionId'),(N'ConversionType'),(N'PaymentId'),(N'PaidAt'),(N'UserId'),(N'VendorKind'),(N'VendorId'),(N'ServiceId'),(N'Status'),(N'CompletedAt'),(N'CancelledAt'),(N'Gross'),(N'Discount'),(N'Refund'),(N'NetRevenue'),(N'VendorShare'),(N'FirstPaidAt'),(N'City'),(N'SessionId'),(N'AnonymousId'),(N'OrderId'),(N'BookingId'),(N'FirstObservedPaidAt');
    IF EXISTS(SELECT 1 FROM @Columns required WHERE NOT EXISTS(SELECT 1 FROM sys.columns c
        WHERE c.object_id=OBJECT_ID(N'tarantula.MarketingConversions',N'V') AND c.name=required.Name))
        THROW 51002,'marketing_view_contract_missing',1;
    DECLARE @Validate nvarchar(max)=N'SET NOCOUNT ON;
IF COALESCE(HAS_PERMS_BY_NAME(''tarantula.MarketingConversions'',''OBJECT'',''SELECT''),0)<>1
    THROW 51004,''marketing_reader_select_missing'',1;
IF COALESCE(HAS_PERMS_BY_NAME(''dbo.Payments'',''OBJECT'',''SELECT''),0)=1
    OR COALESCE(HAS_PERMS_BY_NAME(''dbo.Users'',''OBJECT'',''SELECT''),0)=1
    THROW 51005,''marketing_reader_raw_access_not_allowed'',1;
IF (CASE WHEN IS_SRVROLEMEMBER(''sysadmin'')=1 OR IS_MEMBER(''db_owner'')=1 OR IS_MEMBER(''db_datawriter'')=1
              OR IS_MEMBER(''db_ddladmin'')=1 OR IS_MEMBER(''db_securityadmin'')=1 OR IS_MEMBER(''db_accessadmin'')=1
              OR EXISTS(SELECT 1 FROM sys.fn_my_permissions(NULL,''SERVER'') WHERE permission_name NOT IN
                (''CONNECT SQL'',''VIEW ANY DATABASE'',''VIEW SERVER STATE'',''VIEW SERVER PERFORMANCE STATE'',''VIEW ANY DEFINITION''))
              OR EXISTS(SELECT 1 FROM sys.fn_my_permissions(NULL,''DATABASE'') WHERE permission_name NOT IN
                (''CONNECT'',''SELECT'',''VIEW DEFINITION'',''VIEW DATABASE STATE'',''VIEW DATABASE PERFORMANCE STATE'',''VIEW CHANGE TRACKING'',''REFERENCES'',''VIEW ANY COLUMN ENCRYPTION KEY DEFINITION'',''VIEW ANY COLUMN MASTER KEY DEFINITION''))
              OR EXISTS(SELECT 1 FROM sys.schemas s CROSS APPLY sys.fn_my_permissions(QUOTENAME(s.name),''SCHEMA'') p WHERE p.permission_name NOT IN (''SELECT'',''VIEW DEFINITION'',''VIEW CHANGE TRACKING'',''REFERENCES''))
              OR EXISTS(SELECT 1 FROM sys.objects o CROSS APPLY sys.fn_my_permissions(QUOTENAME(SCHEMA_NAME(o.schema_id))+''.''+QUOTENAME(o.name),''OBJECT'') p
                WHERE o.is_ms_shipped=0 AND p.permission_name NOT IN (''SELECT'',''VIEW DEFINITION'',''VIEW CHANGE TRACKING'',''REFERENCES'',''VIEW ANY COLUMN ENCRYPTION KEY DEFINITION'',''VIEW ANY COLUMN MASTER KEY DEFINITION''))
              THEN 1 ELSE 0 END)=1 THROW 51005, ''marketing_reader_not_readonly'', 1;
SELECT TOP(0) ConversionId,ConversionType,PaymentId,PaidAt,UserId,VendorKind,VendorId,ServiceId,Status,CompletedAt,CancelledAt,Gross,Discount,Refund,NetRevenue,VendorShare,FirstPaidAt,City,SessionId,AnonymousId,OrderId,BookingId,FirstObservedPaidAt FROM tarantula.MarketingConversions;
SELECT CAST(1 AS bit) AS ReaderContractReady;';
    EXECUTE AS USER=N'tarantula_reader';SET @Impersonated=1;
    EXEC sys.sp_executesql @Validate;
    REVERT;SET @Impersonated=0;
    COMMIT TRANSACTION;
    SELECT CAST(1 AS bit) AS InstalledAndReaderContractReady,
        CAST(CASE WHEN OBJECT_ID(N'dbo.PaymentAnalyticsContexts',N'U') IS NULL THEN 0 ELSE 1 END AS bit) AS PaymentContextTablePresent,
        CAST(0 AS bit) AS LifetimeHistoryCertified;
    SELECT PaymentContextTablePresent,BookingRefundWorkflowAvailable,SchemaVersion FROM tarantula.MarketingFinancialCapabilities;
END TRY
BEGIN CATCH
    IF @Impersonated=1 REVERT;
    IF XACT_STATE()<>0 ROLLBACK TRANSACTION;
    SELECT ERROR_NUMBER() AS SqlNumber,CAST(0 AS bit) AS InstalledAndReaderContractReady;
    THROW;
END CATCH;
