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
IF DATABASE_PRINCIPAL_ID(N'tarantula_reader') IS NULL THROW 51103,'history_reader_missing',1;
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
DECLARE @Impersonated bit=0;
BEGIN TRY
EXECUTE AS USER=N'tarantula_reader'; SET @Impersonated=1;
EXEC sys.sp_executesql @Validate;
/* Actual matching source record coverage; no fake zeros on missing/unavailable views. */
SELECT 'HistoryUsers' AS Dataset,COUNT_BIG(*) AS Total,
    COUNT_BIG(CASE WHEN IsPaid=1 THEN 1 END) AS PaidCount,
    COUNT_BIG(CASE WHEN Evidence='applied' THEN 1 END) AS AppliedCount,
    COUNT_BIG(CASE WHEN Evidence='legacy_success' THEN 1 END) AS LegacyCount,
    COUNT_BIG(CASE WHEN Amount IS NULL THEN 1 END) AS UnknownAmountCount,
    MIN(CreatedAt) AS OldestAt,MAX(CreatedAt) AS NewestAt FROM tarantula.HistoryUsers;
SELECT Kind,Evidence,Status,COUNT_BIG(*) AS Total FROM tarantula.HistoryUsers GROUP BY Kind,Evidence,Status;
SELECT 'HistoryOrders' AS Dataset,COUNT_BIG(*) AS Total,
    COUNT_BIG(CASE WHEN IsPaid=1 THEN 1 END) AS PaidCount,
    COUNT_BIG(CASE WHEN Evidence='applied' THEN 1 END) AS AppliedCount,
    COUNT_BIG(CASE WHEN Evidence='legacy_success' THEN 1 END) AS LegacyCount,
    COUNT_BIG(CASE WHEN Amount IS NULL THEN 1 END) AS UnknownAmountCount,
    MIN(CreatedAt) AS OldestAt,MAX(CreatedAt) AS NewestAt FROM tarantula.HistoryOrders;
SELECT Kind,Evidence,Status,COUNT_BIG(*) AS Total FROM tarantula.HistoryOrders GROUP BY Kind,Evidence,Status;
SELECT 'HistoryBookings' AS Dataset,COUNT_BIG(*) AS Total,
    COUNT_BIG(CASE WHEN IsPaid=1 THEN 1 END) AS PaidCount,
    COUNT_BIG(CASE WHEN Evidence='applied' THEN 1 END) AS AppliedCount,
    COUNT_BIG(CASE WHEN Evidence='legacy_success' THEN 1 END) AS LegacyCount,
    COUNT_BIG(CASE WHEN Amount IS NULL THEN 1 END) AS UnknownAmountCount,
    MIN(CreatedAt) AS OldestAt,MAX(CreatedAt) AS NewestAt FROM tarantula.HistoryBookings;
SELECT Kind,Evidence,Status,COUNT_BIG(*) AS Total FROM tarantula.HistoryBookings GROUP BY Kind,Evidence,Status;
SELECT 'HistoryPayments' AS Dataset,COUNT_BIG(*) AS Total,
    COUNT_BIG(CASE WHEN IsPaid=1 THEN 1 END) AS PaidCount,
    COUNT_BIG(CASE WHEN Evidence='applied' THEN 1 END) AS AppliedCount,
    COUNT_BIG(CASE WHEN Evidence='legacy_success' THEN 1 END) AS LegacyCount,
    COUNT_BIG(CASE WHEN Amount IS NULL THEN 1 END) AS UnknownAmountCount,
    MIN(CreatedAt) AS OldestAt,MAX(CreatedAt) AS NewestAt FROM tarantula.HistoryPayments;
SELECT Kind,Evidence,Status,COUNT_BIG(*) AS Total FROM tarantula.HistoryPayments GROUP BY Kind,Evidence,Status;
REVERT; SET @Impersonated=0;
SELECT CAST(1 AS bit) AS Ready,CAST(0 AS bit) AS LifetimeHistoryCertified;
END TRY
BEGIN CATCH
IF @Impersonated=1 REVERT;
THROW;
END CATCH;
