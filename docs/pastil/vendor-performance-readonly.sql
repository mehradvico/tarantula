/* Additive analytics views. Run by the database owner; no account/password/table changes.
   Only public product/service names, public IDs, dates and anonymous order/booking facts.
   Readers remain SELECT-only on the tarantula schema. */
CREATE OR ALTER VIEW tarantula.AnalyticsProductCatalog AS
SELECT i.ProductId, i.Id AS ProductItemId, COALESCE(p.Name, N'') AS ProductName, i.StoreId AS VendorId
FROM dbo.ProductItems AS i JOIN dbo.Products AS p ON p.Id = i.ProductId
JOIN tarantula.AnalyticsEligibleVendors v ON v.VendorKind=1 AND v.VendorId=i.StoreId;
GO

/* Current paid, non-cancelled units after item reductions/refunds; not an immutable sales ledger. */
CREATE OR ALTER VIEW tarantula.AnalyticsProductPurchases AS
SELECT o.Id AS OrderId, paid.PaidAt, i.ProductId, COALESCE(p.Name, N'') AS ProductName, line.Count AS Quantity
FROM dbo.ProductOrderItems AS line
JOIN dbo.ProductItems AS i ON i.Id = line.ProductItemId
JOIN dbo.Products AS p ON p.Id = i.ProductId
JOIN dbo.ProductOrderStores AS os ON os.Id = line.ProductOrderStoreId
JOIN tarantula.AnalyticsEligibleVendors v ON v.VendorKind=1 AND v.VendorId=os.StoreId
JOIN dbo.ProductOrders AS o ON o.Id = os.ProductOrderId
CROSS APPLY (SELECT MIN(AppliedAt) AS PaidAt FROM tarantula.ShopPayments pay WHERE pay.OrderId = o.Id) AS paid
WHERE o.IsPaid = 1 AND o.Deleted = 0 AND line.Deleted = 0 AND line.Count > 0 AND os.Deleted = 0
  AND paid.PaidAt IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM dbo.Codes code WHERE code.Id = o.ProductOrderStateId AND code.Label = N'ProductOrderState_Canceled');
GO

/* One row per booked package. Legacy primary service is included only if there are no item rows.
   CreatedAt is booking creation, converted from the writer's Tehran wall-clock to UTC.
   Bookings are counted distinctly by ReserveId, so multi-service reservations are not duplicated in the total. */
CREATE OR ALTER VIEW tarantula.AnalyticsServiceBookings AS
WITH entries AS (
    SELECT 2 AS VendorKind, r.Id AS ReserveId, r.ClinicId AS VendorId,
           i.ClinicServiceId AS ServiceId, COALESCE(a.Name, N'خدمت کلینیک') AS ServiceName,
           i.ClinicServicePackageId AS PackageId, COALESCE(i.PackageName, p.Name, N'') AS PackageName,
           r.CreateDate, r.IsReserved AS IsPaid,
           CAST(CASE WHEN r.IsCancel = 1 OR i.Status = 3 THEN 1 ELSE 0 END AS bit) AS IsCancelled
    FROM dbo.ClinicReserves r JOIN dbo.ClinicReserveItems i ON i.ClinicReserveId = r.Id
    LEFT JOIN dbo.ClinicServices s ON s.Id = i.ClinicServiceId
    LEFT JOIN dbo.Assistances a ON a.Id = s.AssistanceId
    LEFT JOIN dbo.ClinicServicePackages p ON p.Id = i.ClinicServicePackageId
    UNION ALL
    SELECT 2, r.Id, r.ClinicId, r.ClinicServiceId, COALESCE(a.Name, N'خدمت کلینیک'),
           r.ClinicServicePackageId, COALESCE(p.Name, N''), r.CreateDate, r.IsReserved, r.IsCancel
    FROM dbo.ClinicReserves r
    LEFT JOIN dbo.ClinicServices s ON s.Id = r.ClinicServiceId
    LEFT JOIN dbo.Assistances a ON a.Id = s.AssistanceId
    LEFT JOIN dbo.ClinicServicePackages p ON p.Id = r.ClinicServicePackageId
    WHERE NOT EXISTS (SELECT 1 FROM dbo.ClinicReserveItems i WHERE i.ClinicReserveId = r.Id)
    UNION ALL
    SELECT 3, r.Id, r.GroomerId, i.GroomerServiceId, COALESCE(a.Name, N'خدمت آرایشگاه'),
           i.GroomerServicePackageId, COALESCE(p.Name, N''), r.CreateDate, r.IsReserved, r.IsCancel
    FROM dbo.GroomerReserves r JOIN dbo.GroomerReserveItems i ON i.GroomerReserveId = r.Id
    LEFT JOIN dbo.GroomerServices s ON s.Id = i.GroomerServiceId
    LEFT JOIN dbo.Assistances a ON a.Id = s.AssistanceId
    LEFT JOIN dbo.GroomerServicePackages p ON p.Id = i.GroomerServicePackageId
    UNION ALL
    SELECT 3, r.Id, r.GroomerId, r.GroomerServiceId, COALESCE(a.Name, N'خدمت آرایشگاه'),
           r.GroomerServicePackageId, COALESCE(p.Name, N''), r.CreateDate, r.IsReserved, r.IsCancel
    FROM dbo.GroomerReserves r
    LEFT JOIN dbo.GroomerServices s ON s.Id = r.GroomerServiceId
    LEFT JOIN dbo.Assistances a ON a.Id = s.AssistanceId
    LEFT JOIN dbo.GroomerServicePackages p ON p.Id = r.GroomerServicePackageId
    WHERE NOT EXISTS (SELECT 1 FROM dbo.GroomerReserveItems i WHERE i.GroomerReserveId = r.Id)
    UNION ALL
    SELECT 4, r.Id, r.CoachId, i.CoachServiceId, COALESCE(a.Name, N'خدمت مربی'),
           i.CoachServicePackageId, COALESCE(i.PackageName, p.Name, N''), r.CreateDate, r.IsReserved, r.IsCancel
    FROM dbo.CoachReserves r JOIN dbo.CoachReserveItems i ON i.CoachReserveId = r.Id
    LEFT JOIN dbo.CoachServices s ON s.Id = i.CoachServiceId
    LEFT JOIN dbo.Assistances a ON a.Id = s.AssistanceId
    LEFT JOIN dbo.CoachServicePackages p ON p.Id = i.CoachServicePackageId
    UNION ALL
    SELECT 4, r.Id, r.CoachId, r.CoachServiceId, COALESCE(a.Name, N'خدمت مربی'),
           r.CoachServicePackageId, COALESCE(p.Name, N''), r.CreateDate, r.IsReserved, r.IsCancel
    FROM dbo.CoachReserves r
    LEFT JOIN dbo.CoachServices s ON s.Id = r.CoachServiceId
    LEFT JOIN dbo.Assistances a ON a.Id = s.AssistanceId
    LEFT JOIN dbo.CoachServicePackages p ON p.Id = r.CoachServicePackageId
    WHERE NOT EXISTS (SELECT 1 FROM dbo.CoachReserveItems i WHERE i.CoachReserveId = r.Id)
    UNION ALL
    SELECT 6, r.Id, c.SchoolId, c.Id, COALESCE(c.Name, N'دورهٔ مدرسه'),
           CAST(0 AS bigint), N'', r.CreateDate, r.IsReserved, r.IsCancel
    FROM dbo.SchoolReserves r JOIN dbo.SchoolCourses c ON c.Id = r.SchoolCourseId
    UNION ALL
    SELECT 5, r.Id, r.PansionId, CAST(CASE WHEN p.IsDaycare = 1 THEN 2 ELSE 1 END AS bigint),
           CASE WHEN p.IsDaycare = 1 THEN N'نگهداری ساعتی / مهد' ELSE N'اقامت پانسیون' END,
           CAST(0 AS bigint), N'', r.CreateDate, r.IsReserved, r.IsCancel
    FROM dbo.PansionReserves r JOIN dbo.Pansions p ON p.Id = r.PansionId
)
SELECT e.VendorKind, e.ReserveId, e.VendorId, COALESCE(v.Name, N'') AS VendorName,
       e.ServiceId, e.ServiceName, e.PackageId, e.PackageName,
       CAST(e.CreateDate AT TIME ZONE 'Iran Standard Time' AT TIME ZONE 'UTC' AS datetime2) AS CreatedAt,
       e.IsPaid, e.IsCancelled
FROM entries e JOIN tarantula.Vendors v ON v.VendorKind = e.VendorKind AND v.VendorId = e.VendorId
JOIN tarantula.AnalyticsEligibleVendors allowed ON allowed.VendorKind=e.VendorKind AND allowed.VendorId=e.VendorId;
GO
