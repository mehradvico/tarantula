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
SET NOCOUNT ON;
SET XACT_ABORT ON;
IF SCHEMA_ID(N'tarantula') IS NULL THROW 51101,'history_schema_missing',1;
IF OBJECT_ID(N'tarantula.AnalyticsEligibleVendors',N'V') IS NULL THROW 51101,'history_eligibility_missing',1;
IF DATABASE_PRINCIPAL_ID(N'tarantula_reader') IS NULL THROW 51103,'history_reader_missing',1;
DECLARE @Required TABLE(ObjectName nvarchar(256),ColumnName sysname);
INSERT @Required VALUES (N'dbo.ClinicReserves',N'BookerId'),
(N'dbo.ClinicReserves',N'ClinicId'),
(N'dbo.ClinicReserves',N'CreateDate'),
(N'dbo.ClinicReserves',N'DoneDate'),
(N'dbo.ClinicReserves',N'Id'),
(N'dbo.ClinicReserves',N'IsCancel'),
(N'dbo.ClinicReserves',N'IsReserved'),
(N'dbo.ClinicReserves',N'PaidDate'),
(N'dbo.ClinicReserves',N'Price'),
(N'dbo.CoachReserves',N'BookerId'),
(N'dbo.CoachReserves',N'CoachId'),
(N'dbo.CoachReserves',N'CreateDate'),
(N'dbo.CoachReserves',N'DoneDate'),
(N'dbo.CoachReserves',N'Id'),
(N'dbo.CoachReserves',N'IsCancel'),
(N'dbo.CoachReserves',N'IsReserved'),
(N'dbo.CoachReserves',N'PaidDate'),
(N'dbo.CoachReserves',N'Price'),
(N'dbo.Codes',N'Id'),
(N'dbo.Codes',N'Label'),
(N'dbo.GroomerReserves',N'BookerId'),
(N'dbo.GroomerReserves',N'CreateDate'),
(N'dbo.GroomerReserves',N'DoneDate'),
(N'dbo.GroomerReserves',N'GroomerId'),
(N'dbo.GroomerReserves',N'Id'),
(N'dbo.GroomerReserves',N'IsCancel'),
(N'dbo.GroomerReserves',N'IsReserved'),
(N'dbo.GroomerReserves',N'PaidDate'),
(N'dbo.GroomerReserves',N'Price'),
(N'dbo.PansionReserves',N'BookerId'),
(N'dbo.PansionReserves',N'CreateDate'),
(N'dbo.PansionReserves',N'DoneDate'),
(N'dbo.PansionReserves',N'Id'),
(N'dbo.PansionReserves',N'IsCancel'),
(N'dbo.PansionReserves',N'IsReserved'),
(N'dbo.PansionReserves',N'PansionId'),
(N'dbo.PansionReserves',N'Price'),
(N'dbo.Payments',N'Amount'),
(N'dbo.Payments',N'AppliedDate'),
(N'dbo.Payments',N'CallBackId'),
(N'dbo.Payments',N'CallBackTypeLabel'),
(N'dbo.Payments',N'CreateDate'),
(N'dbo.Payments',N'GatewayStatus'),
(N'dbo.Payments',N'Id'),
(N'dbo.Payments',N'IsSuccess'),
(N'dbo.Payments',N'ProductOrderId'),
(N'dbo.Payments',N'UserId'),
(N'dbo.Payments',N'WalletAmount'),
(N'dbo.ProductOrderStores',N'ProductOrderId'),
(N'dbo.ProductOrderStores',N'StoreId'),
(N'dbo.ProductOrders',N'CancelledDate'),
(N'dbo.ProductOrders',N'CreateDate'),
(N'dbo.ProductOrders',N'Deleted'),
(N'dbo.ProductOrders',N'Id'),
(N'dbo.ProductOrders',N'IsPaid'),
(N'dbo.ProductOrders',N'Price'),
(N'dbo.ProductOrders',N'ProductOrderStateId'),
(N'dbo.ProductOrders',N'UserId'),
(N'dbo.ProductOrders',N'UserReceivedDate'),
(N'dbo.SchoolCourses',N'Id'),
(N'dbo.SchoolCourses',N'SchoolId'),
(N'dbo.SchoolReserves',N'BookerId'),
(N'dbo.SchoolReserves',N'CreateDate'),
(N'dbo.SchoolReserves',N'DoneDate'),
(N'dbo.SchoolReserves',N'Id'),
(N'dbo.SchoolReserves',N'IsCancel'),
(N'dbo.SchoolReserves',N'IsReserved'),
(N'dbo.SchoolReserves',N'Price'),
(N'dbo.SchoolReserves',N'SchoolCourseId'),
(N'dbo.Users',N'CreateDate'),
(N'dbo.Users',N'Deleted'),
(N'dbo.Users',N'Id'),
(N'dbo.Users',N'Locked');
IF EXISTS(SELECT 1 FROM @Required WHERE COL_LENGTH(ObjectName,ColumnName) IS NULL)
    THROW 51101,'history_source_column_missing',1;
/* Never silently truncate/collapse business identifiers used by the fixed ASCII keyset contract. */
IF EXISTS(SELECT 1 FROM dbo.ProductOrders WHERE LEN(Id)=0 OR LEN(Id)>160 OR DATALENGTH(Id)<>2*LEN(Id)
    OR Id COLLATE Latin1_General_100_BIN2 LIKE N'%[^A-Za-z0-9:_-]%'
    OR CONVERT(nvarchar(450),CONVERT(varchar(160),Id)) COLLATE Latin1_General_100_BIN2<>Id COLLATE Latin1_General_100_BIN2)
    THROW 51106,'history_order_id_contract_invalid',1;
DECLARE @Impersonated bit=0;
BEGIN TRY
    BEGIN TRANSACTION;
EXEC sys.sp_executesql N'CREATE OR ALTER VIEW tarantula.HistoryUsers AS
SELECT CONVERT(varchar(160),u.Id) AS RecordId,u.Id AS UserId,CAST(CASE WHEN u.CreateDate>=''19000101'' AND u.CreateDate<''99990101'' THEN u.CreateDate END AT TIME ZONE ''Iran Standard Time'' AT TIME ZONE ''UTC'' AS datetime2) AS CreatedAt,
    CAST(NULL AS datetime2) AS PaidAt,CAST(''user'' AS varchar(16)) AS Kind,CAST(NULL AS bigint) AS VendorId,
    CAST(NULL AS varchar(160)) AS TargetId,CAST(CASE WHEN u.Locked=1 THEN ''locked'' ELSE ''registered'' END AS varchar(24)) AS Status,
    CAST(NULL AS bit) AS IsPaid,CAST(NULL AS decimal(19,4)) AS Amount,CAST(''recorded'' AS varchar(24)) AS Evidence
FROM dbo.Users u WHERE u.Deleted=0;';
EXEC sys.sp_executesql N'CREATE OR ALTER VIEW tarantula.HistoryOrders AS
SELECT CONVERT(varchar(160),o.Id) AS RecordId,o.UserId,CAST(CASE WHEN o.CreateDate>=''19000101'' AND o.CreateDate<''99990101'' THEN o.CreateDate END AT TIME ZONE ''Iran Standard Time'' AT TIME ZONE ''UTC'' AS datetime2) AS CreatedAt,
    CAST(receipt.AppliedAt AS datetime2) AS PaidAt,CAST(''store'' AS varchar(16)) AS Kind,
    CASE WHEN vendors.VendorCount=1 THEN vendors.VendorId END AS VendorId,CONVERT(varchar(160),o.Id) AS TargetId,
    CAST(CASE WHEN o.CancelledDate IS NOT NULL OR EXISTS(SELECT 1 FROM dbo.Codes c WHERE c.Id=o.ProductOrderStateId AND c.Label=''ProductOrderState_Canceled'') THEN ''cancelled''
        WHEN o.Deleted=1 THEN ''deleted'' WHEN o.UserReceivedDate IS NOT NULL THEN ''completed''
        WHEN o.IsPaid=1 THEN ''paid'' ELSE ''pending'' END AS varchar(24)) AS Status,
    CAST(CASE WHEN receipt.HasApplied=1 OR receipt.HasLegacy=1 THEN 1 WHEN receipt.HasTest=1 THEN NULL ELSE o.IsPaid END AS bit) AS IsPaid,TRY_CONVERT(decimal(19,4),o.Price) AS Amount,
    CAST(CASE WHEN receipt.HasApplied=1 THEN ''applied'' WHEN receipt.HasLegacy=1 THEN ''legacy_success'' WHEN receipt.HasTest=1 THEN ''test'' WHEN o.IsPaid=1 THEN ''recorded_paid'' ELSE ''recorded'' END AS varchar(24)) AS Evidence
FROM dbo.ProductOrders o
CROSS APPLY(SELECT COUNT(DISTINCT os.StoreId) AS VendorCount,MIN(os.StoreId) AS VendorId FROM dbo.ProductOrderStores os WHERE os.ProductOrderId=o.Id) vendors
OUTER APPLY (
    SELECT MIN(CASE WHEN p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus=''APPLIED'' THEN p.AppliedDate END) AS AppliedAt,
        MAX(CASE WHEN p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus=''APPLIED'' THEN 1 ELSE 0 END) AS HasApplied,
        MAX(CASE WHEN p.IsSuccess=1 AND (p.GatewayStatus IS NULL OR p.GatewayStatus NOT LIKE ''TEST[_]%'')
            AND (p.AppliedDate IS NULL OR p.GatewayStatus IS NULL OR p.GatewayStatus<>''APPLIED'') THEN 1 ELSE 0 END) AS HasLegacy,
        MAX(CASE WHEN p.GatewayStatus LIKE ''TEST[_]%'' THEN 1 ELSE 0 END) AS HasTest
    FROM dbo.Payments p WHERE p.UserId=o.UserId AND (p.CallBackTypeLabel IS NULL OR p.CallBackTypeLabel NOT IN (''ClinicReserve'',''GroomerReserve'',''CoachReserve'',''PansionReserve'',''SchoolReserve'')) AND (p.ProductOrderId=o.Id OR (p.ProductOrderId IS NULL AND p.CallBackTypeLabel=''ProductOrder'' AND p.CallBackId=o.Id))
) receipt
WHERE vendors.VendorCount>0 AND NOT EXISTS(SELECT 1 FROM dbo.ProductOrderStores os WHERE os.ProductOrderId=o.Id
    AND NOT EXISTS(SELECT 1 FROM tarantula.AnalyticsEligibleVendors v WHERE v.VendorKind=1 AND v.VendorId=os.StoreId));';
EXEC sys.sp_executesql N'CREATE OR ALTER VIEW tarantula.HistoryBookings AS
SELECT CONVERT(varchar(160),CONCAT(''ClinicReserve:'',r.Id)) AS RecordId,r.BookerId AS UserId,
    CAST(CASE WHEN r.CreateDate>=''19000101'' AND r.CreateDate<''99990101'' THEN r.CreateDate END AT TIME ZONE ''Iran Standard Time'' AT TIME ZONE ''UTC'' AS datetime2) AS CreatedAt,
    CAST(CASE WHEN receipt.HasApplied=1 THEN receipt.AppliedAt WHEN receipt.HasTest=1 AND COALESCE(receipt.HasLegacy,0)=0 THEN NULL ELSE CAST(CASE WHEN r.PaidDate>=''19000101'' AND r.PaidDate<''99990101'' THEN r.PaidDate END AT TIME ZONE ''Iran Standard Time'' AT TIME ZONE ''UTC'' AS datetime2) END AS datetime2) AS PaidAt,
    CAST(''clinic'' AS varchar(16)) AS Kind,r.ClinicId AS VendorId,
    CONVERT(varchar(160),CONCAT(''ClinicReserve:'',r.Id)) AS TargetId,
    CAST(CASE WHEN r.IsCancel=1 THEN ''cancelled'' WHEN r.DoneDate IS NOT NULL THEN ''completed'' WHEN r.IsReserved=1 THEN ''paid'' ELSE ''pending'' END AS varchar(24)) AS Status,
    CAST(CASE WHEN receipt.HasApplied=1 OR receipt.HasLegacy=1 THEN 1 WHEN receipt.HasTest=1 THEN NULL ELSE r.IsReserved END AS bit) AS IsPaid,TRY_CONVERT(decimal(19,4),r.Price) AS Amount,
    CAST(CASE WHEN receipt.HasApplied=1 THEN ''applied'' WHEN receipt.HasLegacy=1 THEN ''legacy_success'' WHEN receipt.HasTest=1 THEN ''test'' WHEN r.IsReserved=1 THEN ''recorded_paid'' ELSE ''recorded'' END AS varchar(24)) AS Evidence
FROM dbo.ClinicReserves r 
JOIN tarantula.AnalyticsEligibleVendors v ON v.VendorKind=2 AND v.VendorId=r.ClinicId
OUTER APPLY (
    SELECT MIN(CASE WHEN p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus=''APPLIED'' THEN p.AppliedDate END) AS AppliedAt,
        MAX(CASE WHEN p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus=''APPLIED'' THEN 1 ELSE 0 END) AS HasApplied,
        MAX(CASE WHEN p.IsSuccess=1 AND (p.GatewayStatus IS NULL OR p.GatewayStatus NOT LIKE ''TEST[_]%'')
            AND (p.AppliedDate IS NULL OR p.GatewayStatus IS NULL OR p.GatewayStatus<>''APPLIED'') THEN 1 ELSE 0 END) AS HasLegacy,
        MAX(CASE WHEN p.GatewayStatus LIKE ''TEST[_]%'' THEN 1 ELSE 0 END) AS HasTest
    FROM dbo.Payments p WHERE p.ProductOrderId IS NULL AND p.CallBackTypeLabel=''ClinicReserve'' AND p.CallBackId=CONVERT(varchar(40),r.Id) AND p.UserId=r.BookerId
) receipt
UNION ALL
SELECT CONVERT(varchar(160),CONCAT(''GroomerReserve:'',r.Id)) AS RecordId,r.BookerId AS UserId,
    CAST(CASE WHEN r.CreateDate>=''19000101'' AND r.CreateDate<''99990101'' THEN r.CreateDate END AT TIME ZONE ''Iran Standard Time'' AT TIME ZONE ''UTC'' AS datetime2) AS CreatedAt,
    CAST(CASE WHEN receipt.HasApplied=1 THEN receipt.AppliedAt WHEN receipt.HasTest=1 AND COALESCE(receipt.HasLegacy,0)=0 THEN NULL ELSE CAST(CASE WHEN r.PaidDate>=''19000101'' AND r.PaidDate<''99990101'' THEN r.PaidDate END AT TIME ZONE ''Iran Standard Time'' AT TIME ZONE ''UTC'' AS datetime2) END AS datetime2) AS PaidAt,
    CAST(''groomer'' AS varchar(16)) AS Kind,r.GroomerId AS VendorId,
    CONVERT(varchar(160),CONCAT(''GroomerReserve:'',r.Id)) AS TargetId,
    CAST(CASE WHEN r.IsCancel=1 THEN ''cancelled'' WHEN r.DoneDate IS NOT NULL THEN ''completed'' WHEN r.IsReserved=1 THEN ''paid'' ELSE ''pending'' END AS varchar(24)) AS Status,
    CAST(CASE WHEN receipt.HasApplied=1 OR receipt.HasLegacy=1 THEN 1 WHEN receipt.HasTest=1 THEN NULL ELSE r.IsReserved END AS bit) AS IsPaid,TRY_CONVERT(decimal(19,4),r.Price) AS Amount,
    CAST(CASE WHEN receipt.HasApplied=1 THEN ''applied'' WHEN receipt.HasLegacy=1 THEN ''legacy_success'' WHEN receipt.HasTest=1 THEN ''test'' WHEN r.IsReserved=1 THEN ''recorded_paid'' ELSE ''recorded'' END AS varchar(24)) AS Evidence
FROM dbo.GroomerReserves r 
JOIN tarantula.AnalyticsEligibleVendors v ON v.VendorKind=3 AND v.VendorId=r.GroomerId
OUTER APPLY (
    SELECT MIN(CASE WHEN p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus=''APPLIED'' THEN p.AppliedDate END) AS AppliedAt,
        MAX(CASE WHEN p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus=''APPLIED'' THEN 1 ELSE 0 END) AS HasApplied,
        MAX(CASE WHEN p.IsSuccess=1 AND (p.GatewayStatus IS NULL OR p.GatewayStatus NOT LIKE ''TEST[_]%'')
            AND (p.AppliedDate IS NULL OR p.GatewayStatus IS NULL OR p.GatewayStatus<>''APPLIED'') THEN 1 ELSE 0 END) AS HasLegacy,
        MAX(CASE WHEN p.GatewayStatus LIKE ''TEST[_]%'' THEN 1 ELSE 0 END) AS HasTest
    FROM dbo.Payments p WHERE p.ProductOrderId IS NULL AND p.CallBackTypeLabel=''GroomerReserve'' AND p.CallBackId=CONVERT(varchar(40),r.Id) AND p.UserId=r.BookerId
) receipt
UNION ALL
SELECT CONVERT(varchar(160),CONCAT(''CoachReserve:'',r.Id)) AS RecordId,r.BookerId AS UserId,
    CAST(CASE WHEN r.CreateDate>=''19000101'' AND r.CreateDate<''99990101'' THEN r.CreateDate END AT TIME ZONE ''Iran Standard Time'' AT TIME ZONE ''UTC'' AS datetime2) AS CreatedAt,
    CAST(CASE WHEN receipt.HasApplied=1 THEN receipt.AppliedAt WHEN receipt.HasTest=1 AND COALESCE(receipt.HasLegacy,0)=0 THEN NULL ELSE CAST(CASE WHEN r.PaidDate>=''19000101'' AND r.PaidDate<''99990101'' THEN r.PaidDate END AT TIME ZONE ''Iran Standard Time'' AT TIME ZONE ''UTC'' AS datetime2) END AS datetime2) AS PaidAt,
    CAST(''coach'' AS varchar(16)) AS Kind,r.CoachId AS VendorId,
    CONVERT(varchar(160),CONCAT(''CoachReserve:'',r.Id)) AS TargetId,
    CAST(CASE WHEN r.IsCancel=1 THEN ''cancelled'' WHEN r.DoneDate IS NOT NULL THEN ''completed'' WHEN r.IsReserved=1 THEN ''paid'' ELSE ''pending'' END AS varchar(24)) AS Status,
    CAST(CASE WHEN receipt.HasApplied=1 OR receipt.HasLegacy=1 THEN 1 WHEN receipt.HasTest=1 THEN NULL ELSE r.IsReserved END AS bit) AS IsPaid,TRY_CONVERT(decimal(19,4),r.Price) AS Amount,
    CAST(CASE WHEN receipt.HasApplied=1 THEN ''applied'' WHEN receipt.HasLegacy=1 THEN ''legacy_success'' WHEN receipt.HasTest=1 THEN ''test'' WHEN r.IsReserved=1 THEN ''recorded_paid'' ELSE ''recorded'' END AS varchar(24)) AS Evidence
FROM dbo.CoachReserves r 
JOIN tarantula.AnalyticsEligibleVendors v ON v.VendorKind=4 AND v.VendorId=r.CoachId
OUTER APPLY (
    SELECT MIN(CASE WHEN p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus=''APPLIED'' THEN p.AppliedDate END) AS AppliedAt,
        MAX(CASE WHEN p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus=''APPLIED'' THEN 1 ELSE 0 END) AS HasApplied,
        MAX(CASE WHEN p.IsSuccess=1 AND (p.GatewayStatus IS NULL OR p.GatewayStatus NOT LIKE ''TEST[_]%'')
            AND (p.AppliedDate IS NULL OR p.GatewayStatus IS NULL OR p.GatewayStatus<>''APPLIED'') THEN 1 ELSE 0 END) AS HasLegacy,
        MAX(CASE WHEN p.GatewayStatus LIKE ''TEST[_]%'' THEN 1 ELSE 0 END) AS HasTest
    FROM dbo.Payments p WHERE p.ProductOrderId IS NULL AND p.CallBackTypeLabel=''CoachReserve'' AND p.CallBackId=CONVERT(varchar(40),r.Id) AND p.UserId=r.BookerId
) receipt
UNION ALL
SELECT CONVERT(varchar(160),CONCAT(''PansionReserve:'',r.Id)) AS RecordId,r.BookerId AS UserId,
    CAST(CASE WHEN r.CreateDate>=''19000101'' AND r.CreateDate<''99990101'' THEN r.CreateDate END AT TIME ZONE ''Iran Standard Time'' AT TIME ZONE ''UTC'' AS datetime2) AS CreatedAt,
    CAST(CASE WHEN receipt.HasApplied=1 THEN receipt.AppliedAt WHEN receipt.HasTest=1 AND COALESCE(receipt.HasLegacy,0)=0 THEN NULL ELSE CAST(NULL AS datetime2) END AS datetime2) AS PaidAt,
    CAST(''pansion'' AS varchar(16)) AS Kind,r.PansionId AS VendorId,
    CONVERT(varchar(160),CONCAT(''PansionReserve:'',r.Id)) AS TargetId,
    CAST(CASE WHEN r.IsCancel=1 THEN ''cancelled'' WHEN r.DoneDate IS NOT NULL THEN ''completed'' WHEN r.IsReserved=1 THEN ''paid'' ELSE ''pending'' END AS varchar(24)) AS Status,
    CAST(CASE WHEN receipt.HasApplied=1 OR receipt.HasLegacy=1 THEN 1 WHEN receipt.HasTest=1 THEN NULL ELSE r.IsReserved END AS bit) AS IsPaid,TRY_CONVERT(decimal(19,4),r.Price) AS Amount,
    CAST(CASE WHEN receipt.HasApplied=1 THEN ''applied'' WHEN receipt.HasLegacy=1 THEN ''legacy_success'' WHEN receipt.HasTest=1 THEN ''test'' WHEN r.IsReserved=1 THEN ''recorded_paid'' ELSE ''recorded'' END AS varchar(24)) AS Evidence
FROM dbo.PansionReserves r 
JOIN tarantula.AnalyticsEligibleVendors v ON v.VendorKind=5 AND v.VendorId=r.PansionId
OUTER APPLY (
    SELECT MIN(CASE WHEN p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus=''APPLIED'' THEN p.AppliedDate END) AS AppliedAt,
        MAX(CASE WHEN p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus=''APPLIED'' THEN 1 ELSE 0 END) AS HasApplied,
        MAX(CASE WHEN p.IsSuccess=1 AND (p.GatewayStatus IS NULL OR p.GatewayStatus NOT LIKE ''TEST[_]%'')
            AND (p.AppliedDate IS NULL OR p.GatewayStatus IS NULL OR p.GatewayStatus<>''APPLIED'') THEN 1 ELSE 0 END) AS HasLegacy,
        MAX(CASE WHEN p.GatewayStatus LIKE ''TEST[_]%'' THEN 1 ELSE 0 END) AS HasTest
    FROM dbo.Payments p WHERE p.ProductOrderId IS NULL AND p.CallBackTypeLabel=''PansionReserve'' AND p.CallBackId=CONVERT(varchar(40),r.Id) AND p.UserId=r.BookerId
) receipt
UNION ALL
SELECT CONVERT(varchar(160),CONCAT(''SchoolReserve:'',r.Id)) AS RecordId,r.BookerId AS UserId,
    CAST(CASE WHEN r.CreateDate>=''19000101'' AND r.CreateDate<''99990101'' THEN r.CreateDate END AT TIME ZONE ''Iran Standard Time'' AT TIME ZONE ''UTC'' AS datetime2) AS CreatedAt,
    CAST(CASE WHEN receipt.HasApplied=1 THEN receipt.AppliedAt WHEN receipt.HasTest=1 AND COALESCE(receipt.HasLegacy,0)=0 THEN NULL ELSE CAST(NULL AS datetime2) END AS datetime2) AS PaidAt,
    CAST(''school'' AS varchar(16)) AS Kind,course.SchoolId AS VendorId,
    CONVERT(varchar(160),CONCAT(''SchoolReserve:'',r.Id)) AS TargetId,
    CAST(CASE WHEN r.IsCancel=1 THEN ''cancelled'' WHEN r.DoneDate IS NOT NULL THEN ''completed'' WHEN r.IsReserved=1 THEN ''paid'' ELSE ''pending'' END AS varchar(24)) AS Status,
    CAST(CASE WHEN receipt.HasApplied=1 OR receipt.HasLegacy=1 THEN 1 WHEN receipt.HasTest=1 THEN NULL ELSE r.IsReserved END AS bit) AS IsPaid,TRY_CONVERT(decimal(19,4),r.Price) AS Amount,
    CAST(CASE WHEN receipt.HasApplied=1 THEN ''applied'' WHEN receipt.HasLegacy=1 THEN ''legacy_success'' WHEN receipt.HasTest=1 THEN ''test'' WHEN r.IsReserved=1 THEN ''recorded_paid'' ELSE ''recorded'' END AS varchar(24)) AS Evidence
FROM dbo.SchoolReserves r JOIN dbo.SchoolCourses course ON course.Id=r.SchoolCourseId
JOIN tarantula.AnalyticsEligibleVendors v ON v.VendorKind=6 AND v.VendorId=course.SchoolId
OUTER APPLY (
    SELECT MIN(CASE WHEN p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus=''APPLIED'' THEN p.AppliedDate END) AS AppliedAt,
        MAX(CASE WHEN p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus=''APPLIED'' THEN 1 ELSE 0 END) AS HasApplied,
        MAX(CASE WHEN p.IsSuccess=1 AND (p.GatewayStatus IS NULL OR p.GatewayStatus NOT LIKE ''TEST[_]%'')
            AND (p.AppliedDate IS NULL OR p.GatewayStatus IS NULL OR p.GatewayStatus<>''APPLIED'') THEN 1 ELSE 0 END) AS HasLegacy,
        MAX(CASE WHEN p.GatewayStatus LIKE ''TEST[_]%'' THEN 1 ELSE 0 END) AS HasTest
    FROM dbo.Payments p WHERE p.ProductOrderId IS NULL AND p.CallBackTypeLabel=''SchoolReserve'' AND p.CallBackId=CONVERT(varchar(40),r.Id) AND p.UserId=r.BookerId
) receipt;';
EXEC sys.sp_executesql N'CREATE OR ALTER VIEW tarantula.HistoryPayments AS
SELECT CONVERT(varchar(160),p.Id) AS RecordId,p.UserId,CAST(CASE WHEN p.CreateDate>=''19000101'' AND p.CreateDate<''99990101'' THEN p.CreateDate END AT TIME ZONE ''Iran Standard Time'' AT TIME ZONE ''UTC'' AS datetime2) AS CreatedAt,
    CAST(CASE WHEN p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus=''APPLIED'' THEN p.AppliedDate END AS datetime2) AS PaidAt,
    CAST(CASE WHEN p.ProductOrderId IS NOT NULL OR p.CallBackTypeLabel=''ProductOrder'' THEN ''store''
        WHEN p.CallBackTypeLabel IN (''ClinicReserve'',''GroomerReserve'',''CoachReserve'',''PansionReserve'',''SchoolReserve'') THEN booking.Kind ELSE ''other'' END AS varchar(16)) AS Kind,
    CASE WHEN p.ProductOrderId IS NOT NULL OR p.CallBackTypeLabel=''ProductOrder'' THEN orders.VendorId ELSE booking.VendorId END AS VendorId,
    CAST(CASE WHEN p.ProductOrderId IS NOT NULL OR p.CallBackTypeLabel=''ProductOrder'' THEN orders.TargetId
        WHEN p.CallBackTypeLabel IN (''ClinicReserve'',''GroomerReserve'',''CoachReserve'',''PansionReserve'',''SchoolReserve'') THEN booking.TargetId END AS varchar(160)) AS TargetId,
    CAST(CASE WHEN p.GatewayStatus LIKE ''TEST[_]%'' THEN ''test'' WHEN p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus=''APPLIED'' THEN ''applied''
        WHEN p.IsSuccess=1 THEN ''legacy_success'' WHEN p.IsSuccess=0 THEN ''failed'' ELSE ''pending'' END AS varchar(24)) AS Status,
    CAST(CASE WHEN p.GatewayStatus LIKE ''TEST[_]%'' THEN NULL ELSE p.IsSuccess END AS bit) AS IsPaid,
    TRY_CONVERT(decimal(19,4),TRY_CONVERT(decimal(19,4),p.Amount)+TRY_CONVERT(decimal(19,4),p.WalletAmount)) AS Amount,
    CAST(CASE WHEN p.GatewayStatus LIKE ''TEST[_]%'' THEN ''test'' WHEN p.IsSuccess=1 AND p.AppliedDate IS NOT NULL AND p.GatewayStatus=''APPLIED'' THEN ''applied''
        WHEN p.IsSuccess=1 THEN ''legacy_success'' WHEN p.IsSuccess=0 THEN ''failed'' ELSE ''pending'' END AS varchar(24)) AS Evidence
FROM dbo.Payments p
LEFT JOIN tarantula.HistoryOrders orders ON orders.RecordId=COALESCE(p.ProductOrderId,
    CASE WHEN p.CallBackTypeLabel=''ProductOrder'' THEN p.CallBackId END) AND orders.UserId=p.UserId
LEFT JOIN tarantula.HistoryBookings booking ON booking.RecordId=CONCAT(p.CallBackTypeLabel,'':'',p.CallBackId) AND booking.UserId=p.UserId
    AND p.CallBackTypeLabel IN (''ClinicReserve'',''GroomerReserve'',''CoachReserve'',''PansionReserve'',''SchoolReserve'')
WHERE ((p.ProductOrderId IS NOT NULL OR p.CallBackTypeLabel=''ProductOrder'') AND orders.RecordId IS NOT NULL
        AND (p.CallBackTypeLabel IS NULL OR p.CallBackTypeLabel NOT IN (''ClinicReserve'',''GroomerReserve'',''CoachReserve'',''PansionReserve'',''SchoolReserve'')))
    OR (p.ProductOrderId IS NULL AND p.CallBackTypeLabel IN (''ClinicReserve'',''GroomerReserve'',''CoachReserve'',''PansionReserve'',''SchoolReserve'') AND booking.RecordId IS NOT NULL)
    OR (p.ProductOrderId IS NULL AND (p.CallBackTypeLabel IS NULL OR p.CallBackTypeLabel NOT IN (''ProductOrder'',''ClinicReserve'',''GroomerReserve'',''CoachReserve'',''PansionReserve'',''SchoolReserve'')));';
DECLARE @Views TABLE(Name sysname);
INSERT @Views VALUES (N'HistoryUsers'),(N'HistoryOrders'),(N'HistoryBookings'),(N'HistoryPayments');
DECLARE @Columns TABLE(Name sysname);
INSERT @Columns VALUES (N'RecordId'),(N'UserId'),(N'CreatedAt'),(N'PaidAt'),(N'Kind'),(N'VendorId'),(N'TargetId'),(N'Status'),(N'IsPaid'),(N'Amount'),(N'Evidence');
IF EXISTS(SELECT 1 FROM @Views v CROSS JOIN @Columns required WHERE NOT EXISTS(
    SELECT 1 FROM sys.columns c WHERE c.object_id=OBJECT_ID(N'tarantula.'+v.Name,N'V') AND c.name=required.Name))
    THROW 51102,'history_view_contract_missing',1;
IF EXISTS(SELECT 1 FROM @Views v JOIN sys.columns c ON c.object_id=OBJECT_ID(N'tarantula.'+v.Name,N'V')
    WHERE NOT EXISTS(SELECT 1 FROM @Columns expected WHERE expected.Name=c.name)) THROW 51102,'history_view_extra_column',1;
DECLARE @Validate nvarchar(max)=N'SET NOCOUNT ON;
IF COALESCE(HAS_PERMS_BY_NAME(''tarantula.HistoryUsers'',''OBJECT'',''SELECT''),0)<>1 THROW 51104,''history_reader_select_missing'',1;
IF COALESCE(HAS_PERMS_BY_NAME(''tarantula.HistoryOrders'',''OBJECT'',''SELECT''),0)<>1 THROW 51104,''history_reader_select_missing'',1;
IF COALESCE(HAS_PERMS_BY_NAME(''tarantula.HistoryBookings'',''OBJECT'',''SELECT''),0)<>1 THROW 51104,''history_reader_select_missing'',1;
IF COALESCE(HAS_PERMS_BY_NAME(''tarantula.HistoryPayments'',''OBJECT'',''SELECT''),0)<>1 THROW 51104,''history_reader_select_missing'',1;
IF COALESCE(HAS_PERMS_BY_NAME(''dbo.ClinicReserves'',''OBJECT'',''SELECT''),0)=1 THROW 51105,''history_reader_raw_access_not_allowed'',1;
IF COALESCE(HAS_PERMS_BY_NAME(''dbo.CoachReserves'',''OBJECT'',''SELECT''),0)=1 THROW 51105,''history_reader_raw_access_not_allowed'',1;
IF COALESCE(HAS_PERMS_BY_NAME(''dbo.Codes'',''OBJECT'',''SELECT''),0)=1 THROW 51105,''history_reader_raw_access_not_allowed'',1;
IF COALESCE(HAS_PERMS_BY_NAME(''dbo.GroomerReserves'',''OBJECT'',''SELECT''),0)=1 THROW 51105,''history_reader_raw_access_not_allowed'',1;
IF COALESCE(HAS_PERMS_BY_NAME(''dbo.PansionReserves'',''OBJECT'',''SELECT''),0)=1 THROW 51105,''history_reader_raw_access_not_allowed'',1;
IF COALESCE(HAS_PERMS_BY_NAME(''dbo.Payments'',''OBJECT'',''SELECT''),0)=1 THROW 51105,''history_reader_raw_access_not_allowed'',1;
IF COALESCE(HAS_PERMS_BY_NAME(''dbo.ProductOrderStores'',''OBJECT'',''SELECT''),0)=1 THROW 51105,''history_reader_raw_access_not_allowed'',1;
IF COALESCE(HAS_PERMS_BY_NAME(''dbo.ProductOrders'',''OBJECT'',''SELECT''),0)=1 THROW 51105,''history_reader_raw_access_not_allowed'',1;
IF COALESCE(HAS_PERMS_BY_NAME(''dbo.SchoolCourses'',''OBJECT'',''SELECT''),0)=1 THROW 51105,''history_reader_raw_access_not_allowed'',1;
IF COALESCE(HAS_PERMS_BY_NAME(''dbo.SchoolReserves'',''OBJECT'',''SELECT''),0)=1 THROW 51105,''history_reader_raw_access_not_allowed'',1;
IF COALESCE(HAS_PERMS_BY_NAME(''dbo.Users'',''OBJECT'',''SELECT''),0)=1 THROW 51105,''history_reader_raw_access_not_allowed'',1;
IF (CASE WHEN IS_SRVROLEMEMBER(''sysadmin'')=1 OR IS_MEMBER(''db_owner'')=1 OR IS_MEMBER(''db_datawriter'')=1
              OR IS_MEMBER(''db_ddladmin'')=1 OR IS_MEMBER(''db_securityadmin'')=1 OR IS_MEMBER(''db_accessadmin'')=1
              OR EXISTS(SELECT 1 FROM sys.fn_my_permissions(NULL,''SERVER'') WHERE permission_name NOT IN
                (''CONNECT SQL'',''VIEW ANY DATABASE'',''VIEW SERVER STATE'',''VIEW SERVER PERFORMANCE STATE'',''VIEW ANY DEFINITION''))
              OR EXISTS(SELECT 1 FROM sys.fn_my_permissions(NULL,''DATABASE'') WHERE permission_name NOT IN
                (''CONNECT'',''SELECT'',''VIEW DEFINITION'',''VIEW DATABASE STATE'',''VIEW DATABASE PERFORMANCE STATE'',''VIEW CHANGE TRACKING'',''REFERENCES'',''VIEW ANY COLUMN ENCRYPTION KEY DEFINITION'',''VIEW ANY COLUMN MASTER KEY DEFINITION''))
              OR EXISTS(SELECT 1 FROM sys.schemas s CROSS APPLY sys.fn_my_permissions(QUOTENAME(s.name),''SCHEMA'') p WHERE p.permission_name NOT IN (''SELECT'',''VIEW DEFINITION'',''VIEW CHANGE TRACKING'',''REFERENCES''))
              OR EXISTS(SELECT 1 FROM sys.objects o CROSS APPLY sys.fn_my_permissions(QUOTENAME(SCHEMA_NAME(o.schema_id))+''.''+QUOTENAME(o.name),''OBJECT'') p
                WHERE o.is_ms_shipped=0 AND p.permission_name NOT IN (''SELECT'',''VIEW DEFINITION'',''VIEW CHANGE TRACKING'',''REFERENCES'',''VIEW ANY COLUMN ENCRYPTION KEY DEFINITION'',''VIEW ANY COLUMN MASTER KEY DEFINITION''))
              THEN 1 ELSE 0 END)=1 THROW 51005, ''history_reader_not_readonly'', 1;
SELECT TOP(0) RecordId,UserId,CreatedAt,PaidAt,Kind,VendorId,TargetId,Status,IsPaid,Amount,Evidence FROM tarantula.HistoryUsers;
SELECT TOP(0) RecordId,UserId,CreatedAt,PaidAt,Kind,VendorId,TargetId,Status,IsPaid,Amount,Evidence FROM tarantula.HistoryOrders;
SELECT TOP(0) RecordId,UserId,CreatedAt,PaidAt,Kind,VendorId,TargetId,Status,IsPaid,Amount,Evidence FROM tarantula.HistoryBookings;
SELECT TOP(0) RecordId,UserId,CreatedAt,PaidAt,Kind,VendorId,TargetId,Status,IsPaid,Amount,Evidence FROM tarantula.HistoryPayments;
';
EXECUTE AS USER=N'tarantula_reader'; SET @Impersonated=1;
EXEC sys.sp_executesql @Validate;
REVERT; SET @Impersonated=0;
COMMIT TRANSACTION;
SELECT CAST(1 AS bit) AS InstalledAndReaderContractReady,CAST(0 AS bit) AS LifetimeHistoryCertified;
END TRY
BEGIN CATCH
    IF @Impersonated=1 REVERT;
    IF XACT_STATE()<>0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
