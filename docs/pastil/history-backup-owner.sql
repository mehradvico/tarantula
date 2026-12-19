/* OWNER SELECT ONLY. Save these result sets to a private schema-only backup before installation.
   An absent view is recorded explicitly; do not back up or copy customer/business row data.
   Installer changes only these four views and never permissions. */
SET NOCOUNT ON;
SELECT DB_NAME() AS DatabaseName,SYSUTCDATETIME() AS CapturedAtUtc;
SELECT wanted.Name,CASE WHEN existing.object_id IS NULL THEN 'absent' ELSE 'present' END AS PreviousState,
    modules.definition AS PreviousDefinition,modules.uses_ansi_nulls AS UsesAnsiNulls,
    modules.uses_quoted_identifier AS UsesQuotedIdentifier
FROM (VALUES (N'HistoryUsers'),(N'HistoryOrders'),(N'HistoryBookings'),(N'HistoryPayments')) wanted(Name)
LEFT JOIN sys.views existing ON existing.name=wanted.Name AND existing.schema_id=SCHEMA_ID(N'tarantula')
LEFT JOIN sys.sql_modules modules ON modules.object_id=existing.object_id;
SELECT OBJECT_SCHEMA_NAME(p.major_id) AS SchemaName,OBJECT_NAME(p.major_id) AS ObjectName,
    USER_NAME(p.grantee_principal_id) AS Grantee,p.state_desc,p.permission_name,p.minor_id
FROM sys.database_permissions p
WHERE p.class=1 AND p.major_id IN (OBJECT_ID(N'tarantula.HistoryUsers'),OBJECT_ID(N'tarantula.HistoryOrders'),
    OBJECT_ID(N'tarantula.HistoryBookings'),OBJECT_ID(N'tarantula.HistoryPayments'));
