/* OWNER/OPERATOR READINESS ONLY. SELECT/metadata/EXECUTE AS checks; no grants, tables or data changes.
   Run against the same approved reporting database as the existing tarantula_reader.
   Impersonation requires owner/IMPERSONATE authority; failure is NOT permission to broaden the reader.
   Do not run via a writable application connection. No credentials are embedded. */
SET NOCOUNT ON;
SET XACT_ABORT ON;
DECLARE @Reader sysname=N'tarantula_reader';
IF DATABASE_PRINCIPAL_ID(@Reader) IS NULL THROW 51003,'marketing_reader_missing',1;
DECLARE @Columns TABLE(Name sysname NOT NULL PRIMARY KEY);
INSERT @Columns VALUES (N'ConversionId'),(N'ConversionType'),(N'PaymentId'),(N'PaidAt'),(N'UserId'),(N'VendorKind'),(N'VendorId'),(N'ServiceId'),(N'Status'),(N'CompletedAt'),(N'CancelledAt'),(N'Gross'),(N'Discount'),(N'Refund'),(N'NetRevenue'),(N'VendorShare'),(N'FirstPaidAt'),(N'City'),(N'SessionId'),(N'AnonymousId'),(N'OrderId'),(N'BookingId'),(N'FirstObservedPaidAt');
SELECT required.Name AS MissingViewColumn FROM @Columns required
WHERE NOT EXISTS(SELECT 1 FROM sys.columns c WHERE c.object_id=OBJECT_ID(N'tarantula.MarketingConversions',N'V') AND c.name=required.Name);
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
DECLARE @Impersonated bit=0;
BEGIN TRY
    EXECUTE AS USER=N'tarantula_reader';SET @Impersonated=1;
    EXEC sys.sp_executesql @Validate;
    REVERT;SET @Impersonated=0;
    SELECT PaymentContextTablePresent,BookingRefundWorkflowAvailable,SchemaVersion FROM tarantula.MarketingFinancialCapabilities;
    SELECT CAST(1 AS bit) AS Ready,
        CAST(CASE WHEN OBJECT_ID(N'dbo.PaymentAnalyticsContexts',N'U') IS NULL THEN 0 ELSE 1 END AS bit) AS PaymentContextTablePresent,
        CAST(0 AS bit) AS LifetimeHistoryCertified; /* An operator certification/config decision, never inferred by this probe. */
END TRY
BEGIN CATCH
    IF @Impersonated=1 REVERT;
    SELECT ERROR_NUMBER() AS SqlNumber,CAST(0 AS bit) AS Ready;
    THROW;
END CATCH;
