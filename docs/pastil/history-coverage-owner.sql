/* OWNER SELECT ONLY; counts only, no identifying business rows. Separate from reader readiness.
   Measures retained source rows and today's policy exclusions, not lifetime historical completeness. */
SET NOCOUNT ON;
SELECT 'users' AS Dataset,COUNT_BIG(*) AS RetainedSource,
    COUNT_BIG(history.RecordId) AS Included,COUNT_BIG(*)-COUNT_BIG(history.RecordId) AS Excluded
FROM dbo.Users source LEFT JOIN tarantula.HistoryUsers history ON history.UserId=source.Id
UNION ALL
SELECT 'orders',COUNT_BIG(*),COUNT_BIG(history.RecordId),COUNT_BIG(*)-COUNT_BIG(history.RecordId)
FROM dbo.ProductOrders source LEFT JOIN tarantula.HistoryOrders history ON history.RecordId=source.Id
UNION ALL
SELECT 'bookings',COUNT_BIG(*),COUNT_BIG(history.RecordId),COUNT_BIG(*)-COUNT_BIG(history.RecordId)
FROM (
    SELECT CONCAT('ClinicReserve:',Id) AS RecordId FROM dbo.ClinicReserves
    UNION ALL SELECT CONCAT('GroomerReserve:',Id) FROM dbo.GroomerReserves
    UNION ALL SELECT CONCAT('CoachReserve:',Id) FROM dbo.CoachReserves
    UNION ALL SELECT CONCAT('PansionReserve:',Id) FROM dbo.PansionReserves
    UNION ALL SELECT CONCAT('SchoolReserve:',Id) FROM dbo.SchoolReserves
) source LEFT JOIN tarantula.HistoryBookings history ON history.RecordId=source.RecordId
UNION ALL
SELECT 'payments',COUNT_BIG(*),COUNT_BIG(history.RecordId),COUNT_BIG(*)-COUNT_BIG(history.RecordId)
FROM dbo.Payments source LEFT JOIN tarantula.HistoryPayments history ON history.RecordId=CONVERT(varchar(160),source.Id);

/* Verify attempts retained/excluded without leaking arbitrary legacy gateway strings or callback IDs. */
SELECT CASE WHEN history.RecordId IS NULL THEN 'excluded_target' ELSE 'included' END AS Coverage,
    CASE WHEN source.GatewayStatus LIKE 'TEST[_]%' THEN 'test'
        WHEN source.IsSuccess=1 AND source.AppliedDate IS NOT NULL AND source.GatewayStatus='APPLIED' THEN 'applied'
        WHEN source.IsSuccess=1 THEN 'legacy_success' WHEN source.IsSuccess=0 THEN 'failed' ELSE 'pending' END AS Evidence,
    COUNT_BIG(*) AS Total
FROM dbo.Payments source LEFT JOIN tarantula.HistoryPayments history ON history.RecordId=CONVERT(varchar(160),source.Id)
GROUP BY CASE WHEN history.RecordId IS NULL THEN 'excluded_target' ELSE 'included' END,
    CASE WHEN source.GatewayStatus LIKE 'TEST[_]%' THEN 'test'
        WHEN source.IsSuccess=1 AND source.AppliedDate IS NOT NULL AND source.GatewayStatus='APPLIED' THEN 'applied'
        WHEN source.IsSuccess=1 THEN 'legacy_success' WHEN source.IsSuccess=0 THEN 'failed' ELSE 'pending' END;

SELECT OBJECT_NAME(c.object_id) AS ViewName,c.name AS ColumnName,t.name AS SqlType,c.max_length,c.precision,c.scale,c.is_nullable
FROM sys.columns c JOIN sys.types t ON t.user_type_id=c.user_type_id
WHERE c.object_id IN (OBJECT_ID(N'tarantula.HistoryUsers'),OBJECT_ID(N'tarantula.HistoryOrders'),
    OBJECT_ID(N'tarantula.HistoryBookings'),OBJECT_ID(N'tarantula.HistoryPayments'))
ORDER BY ViewName,c.column_id;
