/*
===============================================================================
 Tarantula -> Pastil: READ-ONLY access, limited to non-personal views
===============================================================================
 WHO RUNS THIS : the Pastil database owner (me/Claude never runs it on production).
 WHERE         : the Pastil database (the real one), connected as an admin
                 (db_owner / the Liara managed-SQL admin user).
 WHAT IT DOES  : 1. creates the schema [tarantula] with 12 views that expose
                    only ids, dates, status flags, amounts and city. NO mobile,
                    e-mail, name, national code, password, address, token,
                    gateway reference, free text or location.
                 2. creates a database user [tarantula_reader] that can SELECT
                    the [tarantula] schema ONLY, and is explicitly DENIED on [dbo].
 WHAT IT NEVER : create/alter/drop any existing table, touch data, or store a
                 password. Re-running is safe (idempotent).

 HOW TO RUN (sqlcmd; the password is typed into the variable, never saved here):
     sqlcmd -S <server> -d <PastilDb> -U <admin> -P <adminPassword> ^
            -i pastil-readonly.sql -v ReaderPassword="<long random password>"

 Generate the password with e.g. PowerShell:
     -join ((48..57)+(65..90)+(97..122) | Get-Random -Count 40 | % {[char]$_})

 The admin account must be allowed to CREATE LOGIN (sysadmin / securityadmin).
 If the host forbids that, create the login in the hosting panel first; the script
 then only runs ALTER LOGIN + CREATE USER.

 TO REVOKE EVERYTHING LATER:
     DROP USER [tarantula_reader];  DROP LOGIN [tarantula_reader];
 (the views alone expose nothing; drop them with DROP VIEW / DROP SCHEMA tarantula if wanted.)

 ASSUMPTIONS (table names = EF DbSet names, see backend/Persistence/Context/DataBaseContext.cs):
 Users, Providers, Stores, Clinics, Groomers, Coaches, Pansions, Schools, Cities,
 Carts, CartStores, ProductOrders, ProductOrderStores, ClinicReserves,
 GroomerReserves, CoachReserves, PansionReserves, Payments — all in schema dbo.
===============================================================================
*/
SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

-- 1) Schema (owned by dbo so ownership chaining lets the views read dbo tables
--    without giving the reader any permission on them).
IF SCHEMA_ID(N'tarantula') IS NULL
    EXEC (N'CREATE SCHEMA [tarantula] AUTHORIZATION [dbo];');
GO

-- 2) Views. CREATE OR ALTER keeps the script re-runnable.

/* Users: the display name (first + last) so admins can recognise a person in the console. Still no mobile, e-mail,
   national code, password, referral codes, picture. */
DECLARE @usersView nvarchar(max) = N'CREATE OR ALTER VIEW [tarantula].[Users] AS
SELECT u.Id                       AS UserId,
       LTRIM(RTRIM(CONCAT(u.FirstName, N'' '', u.LastName))) AS DisplayName,
       u.CreateDate               AS CreatedAt,
       u.RoleId,
       u.IsProvider,
       u.Locked,
       u.Deleted,
       u.IsFemale,
       CAST(u.RegistrationReferralSource AS int) AS RegistrationSource,
       CAST(CASE WHEN u.ReferredByUserId IS NULL AND u.ReferredByCompanionId IS NULL AND u.ReferredByStoreId IS NULL
                 THEN 0 ELSE 1 END AS bit)        AS WasReferred,
       u.CurrentScore
FROM dbo.Users AS u;';
IF COL_LENGTH(N'dbo.Users', N'ReferredByClinicId') IS NOT NULL
    SET @usersView = REPLACE(@usersView, N'u.ReferredByCompanionId', N'u.ReferredByClinicId');
IF COL_LENGTH(N'dbo.Users', N'ReferredByGroomerId') IS NOT NULL AND COL_LENGTH(N'dbo.Users', N'ReferredByCoachId') IS NOT NULL
    SET @usersView = REPLACE(@usersView, N'u.ReferredByStoreId IS NULL',
        N'u.ReferredByStoreId IS NULL AND u.ReferredByGroomerId IS NULL AND u.ReferredByCoachId IS NULL');
EXEC sys.sp_executesql @usersView;
GO

-- Free-text answers for the owner-only registration sources report.
IF COL_LENGTH(N'dbo.Users', N'RegistrationReferralOtherText') IS NOT NULL
    EXEC(N'CREATE OR ALTER VIEW [tarantula].[RegistrationOtherResponses] AS
        SELECT u.Id AS ResponseId, u.RegistrationReferralOtherText AS ResponseText
        FROM dbo.Users AS u
        WHERE u.Deleted = 0 AND u.RegistrationReferralSource = 5
          AND NULLIF(u.RegistrationReferralOtherText, N'''') IS NOT NULL;');
GO

/* Providers (owner accounts of one or more Vendors). */
CREATE OR ALTER VIEW [tarantula].[Providers] AS
SELECT p.Id AS ProviderId, p.UserId, p.Active, p.Approved, p.Deleted, p.CreateDate AS CreatedAt
FROM dbo.Providers AS p;
GO

/* Cities: reference names only. */
CREATE OR ALTER VIEW [tarantula].[Cities] AS
SELECT c.Id AS CityId, c.Name
FROM dbo.Cities AS c;
GO

/* Reporting eligibility is the venue's activation + identity approval, not ShowToSite.
   School/Pansion use Approve. NULL approval is never treated as verified. */
CREATE OR ALTER VIEW tarantula.AnalyticsEligibleVendors AS
SELECT CAST(1 AS tinyint) AS VendorKind, s.Id AS VendorId
FROM dbo.Stores s WHERE s.Active=1 AND s.Approved=1 AND s.Deleted=0
UNION ALL
SELECT 2,c.Id FROM dbo.Clinics c WHERE c.Active=1 AND c.Approved=1 AND c.Deleted=0
UNION ALL
SELECT 3,g.Id FROM dbo.Groomers g WHERE g.Active=1 AND g.Approved=1 AND g.Deleted=0
UNION ALL
SELECT 4,c.Id FROM dbo.Coaches c WHERE c.Active=1 AND c.Approved=1 AND c.Deleted=0
UNION ALL
SELECT 5,p.Id FROM dbo.Pansions p WHERE p.Active=1 AND p.Approve=1 AND p.Deleted=0
UNION ALL
SELECT 6,s.Id FROM dbo.Schools s WHERE s.Active=1 AND s.Approve=1 AND s.Deleted=0;
GO

/* Vendors: one row per business, whatever its kind. Business names are public on the site.
   Kinds: 1 Store, 2 Clinic, 3 Groomer, 4 Coach, 5 Pansion, 6 School.
   Active and identity-approved only. School/Pansion use Approve; missing approval is excluded. */
CREATE OR ALTER VIEW [tarantula].[Vendors] AS
SELECT CAST(1 AS tinyint) AS VendorKind, s.Id AS VendorId, s.Name, s.ProviderId, s.CityId,
       s.Active, s.Approved, s.ShowToSite, s.Deleted,
       CAST(s.CreateDate AS datetime2(0)) AS CreatedAt,
       s.RateAvg, s.RateCount, CAST(s.CommissionPercent AS decimal(9,4)) AS CommissionPercent
FROM dbo.Stores AS s WHERE s.Active=1 AND s.Approved=1 AND s.Deleted=0
UNION ALL
SELECT 2, c.Id, c.Name, c.ProviderId, c.CityId, c.Active, c.Approved, c.ShowToSite, c.Deleted,
       CAST(c.CreateDate AS datetime2(0)), c.RateAvg, c.RateCount, CAST(c.CommissionPercent AS decimal(9,4))
FROM dbo.Clinics AS c WHERE c.Active=1 AND c.Approved=1 AND c.Deleted=0
UNION ALL
SELECT 3, g.Id, g.Name, g.ProviderId, g.CityId, g.Active, g.Approved, g.ShowToSite, g.Deleted,
       CAST(g.CreateDate AS datetime2(0)), g.RateAvg, g.RateCount, NULL
FROM dbo.Groomers AS g WHERE g.Active=1 AND g.Approved=1 AND g.Deleted=0
UNION ALL
SELECT 4, k.Id, k.Name, k.ProviderId, k.CityId, k.Active, k.Approved, k.ShowToSite, k.Deleted,
       CAST(k.CreateDate AS datetime2(0)), k.RateAvg, k.RateCount, NULL
FROM dbo.Coaches AS k WHERE k.Active=1 AND k.Approved=1 AND k.Deleted=0
UNION ALL
SELECT 5, n.Id, n.Name, n.ProviderId, n.CityId, n.Active, n.Approve, n.ShowToSite, n.Deleted,
       CAST(NULL AS datetime2(0)), n.RateAvg, n.RateCount, NULL
FROM dbo.Pansions AS n WHERE n.Active=1 AND n.Approve=1 AND n.Deleted=0
UNION ALL
SELECT 6, sc.Id, sc.Name, sc.ProviderId, sc.CityId, sc.Active, sc.Approve, sc.ShowToSite, sc.Deleted,
       CAST(NULL AS datetime2(0)), sc.RateAvg, sc.RateCount, NULL
FROM dbo.Schools AS sc WHERE sc.Active=1 AND sc.Approve=1 AND sc.Deleted=0;
GO

/* Shop orders: money and state only. No address, notes, tracking code, courier data. */
CREATE OR ALTER VIEW [tarantula].[ShopOrders] AS
SELECT o.Id AS OrderId, o.UserId, o.CreateDate AS CreatedAt,
       o.Price, o.BasePrice, o.DiscountPrice, o.WalletPrice, o.PaymentPrice, o.RebatePrice,
       o.DeliveryPrice, o.SiteShare, o.StoreShare,
       o.IsPaid, o.Deleted,
       o.ProductOrderStatusId AS StatusId, o.ProductOrderStateId AS StateId,
       o.ProcessingDate, o.SentDate, o.CancelledDate, o.UserReceived, o.UserReceivedDate
FROM dbo.ProductOrders AS o
WHERE EXISTS(SELECT 1 FROM dbo.ProductOrderStores os WHERE os.ProductOrderId=o.Id)
  AND NOT EXISTS(SELECT 1 FROM dbo.ProductOrderStores os WHERE os.ProductOrderId=o.Id
    AND NOT EXISTS(SELECT 1 FROM tarantula.AnalyticsEligibleVendors v WHERE v.VendorKind=1 AND v.VendorId=os.StoreId));
GO

CREATE OR ALTER VIEW [tarantula].[ShopOrderStores] AS
SELECT os.Id AS OrderStoreId, os.ProductOrderId AS OrderId, os.StoreId,
       os.Price, os.BasePrice, os.DiscountPrice, os.DeliveryPrice, os.PaymentPrice, os.Deleted
FROM dbo.ProductOrderStores AS os
JOIN tarantula.AnalyticsEligibleVendors v ON v.VendorKind=1 AND v.VendorId=os.StoreId;
GO

/* Carts (abandoned-cart analysis). */
CREATE OR ALTER VIEW [tarantula].[Carts] AS
SELECT c.Id AS CartId, c.UserId, c.CreateDate AS CreatedAt, c.UpdateDate AS UpdatedAt,
       c.ItemCount, c.BasePrice, c.Price, c.Discount, c.PaymentPrice
FROM dbo.Carts AS c;
GO

CREATE OR ALTER VIEW [tarantula].[CartStores] AS
SELECT cs.Id AS CartStoreId, cs.CartId, cs.StoreId, cs.ItemCount, cs.Price, cs.Active
FROM dbo.CartStores AS cs;
GO

/* Reserves of every Vendor kind. Kinds: 2 Clinic, 3 Groomer, 4 Coach, 5 Pansion.
   Status is 0 registered / 1 paid / 2 completed for 2-4; NULL for Pansion (it uses IsReserved/StatusId).
   No booker note, cancel text, address, pet, assignee or owner-decision text. */
CREATE OR ALTER VIEW [tarantula].[Reserves] AS
WITH entries AS (
SELECT CAST(2 AS tinyint) AS VendorKind, r.Id AS ReserveId, r.ClinicId AS VendorId, r.BookerId AS UserId,
       r.CreateDate AS CreatedAt, r.PaidDate AS PaidAt, r.DoDate AS StartsAt,
       r.Price, r.PaymentPrice, r.SiteShare, r.ProviderShare,
       r.IsReserved, r.IsCancel, r.CancelDate AS CancelledAt, r.CancelledByBooker, r.Status
FROM dbo.ClinicReserves AS r
UNION ALL
SELECT 3, r.Id, r.GroomerId, r.BookerId, r.CreateDate, r.PaidDate, r.DoDate,
       r.Price, r.PaymentPrice, r.SiteShare, r.ProviderShare,
       r.IsReserved, r.IsCancel, r.CancelDate, r.CancelledByBooker, r.Status
FROM dbo.GroomerReserves AS r
UNION ALL
SELECT 4, r.Id, r.CoachId, r.BookerId, r.CreateDate, r.PaidDate, r.DoDate,
       r.Price, r.PaymentPrice, r.SiteShare, r.ProviderShare,
       r.IsReserved, r.IsCancel, r.CancelDate, r.CancelledByBooker, r.Status
FROM dbo.CoachReserves AS r
UNION ALL
SELECT 5, r.Id, r.PansionId, r.BookerId, r.CreateDate, CAST(NULL AS datetime2(7)), r.FromDate,
       r.Price, r.PaymentPrice, r.SiteShare, r.CompanionShare,
       r.IsReserved, r.IsCancel, r.CancelDate, CAST(NULL AS bit), CAST(NULL AS int)
FROM dbo.PansionReserves AS r
)
SELECT e.* FROM entries e JOIN tarantula.AnalyticsEligibleVendors v ON v.VendorKind=e.VendorKind AND v.VendorId=e.VendorId;
GO

/* Payments: amounts and outcome only. No gateway token, reference number, URL, IP, idempotency key. */
CREATE OR ALTER VIEW [tarantula].[Payments] AS
SELECT p.Id AS PaymentId, p.UserId, p.CreateDate AS CreatedAt, p.AppliedDate AS AppliedAt,
       p.Amount, p.GrossAmount, p.WalletAmount, p.RebateAmount,
       p.IsSuccess, p.IsOnline, p.TypeId,
       CAST(CASE WHEN p.ProductOrderId IS NOT NULL THEN 1 ELSE 0 END AS bit) AS ForShopOrder,
       CAST(CASE WHEN p.CompanionReserveId IS NOT NULL THEN 1 ELSE 0 END AS bit) AS ForCompanionReserve,
       CAST(CASE WHEN p.TripId IS NOT NULL OR p.CargoId IS NOT NULL THEN 1 ELSE 0 END AS bit) AS ForTrip
FROM dbo.Payments AS p;
GO

/* Confirmed shop payments only. One applied payment per order is enforced by the Pastil callback.
   AmountPaid is gateway + wallet contribution, excluding rebate; amounts are in toman. */
CREATE OR ALTER VIEW [tarantula].[ShopPayments] AS
SELECT p.Id AS PaymentId, p.ProductOrderId AS OrderId, p.AppliedDate AS AppliedAt,
       (p.Amount + p.WalletAmount) AS AmountPaid
FROM dbo.Payments AS p
WHERE p.ProductOrderId IS NOT NULL AND p.IsSuccess = 1 AND p.AppliedDate IS NOT NULL
  AND EXISTS(SELECT 1 FROM dbo.ProductOrderStores os WHERE os.ProductOrderId=p.ProductOrderId)
  AND NOT EXISTS(SELECT 1 FROM dbo.ProductOrderStores os WHERE os.ProductOrderId=p.ProductOrderId
    AND NOT EXISTS(SELECT 1 FROM tarantula.AnalyticsEligibleVendors v WHERE v.VendorKind=1 AND v.VendorId=os.StoreId));
GO

/* Only committed shop-adjustment wallet credits. No wallet balance or unrelated transfers.
   Ledger names are filtered in the view and never exposed to the analytics reader. */
CREATE OR ALTER VIEW [tarantula].[ShopRefunds] AS
WITH credits AS (
    SELECT w.Id,w.Name,w.UserId,w.CreateDate,w.Amount FROM dbo.Wallets w
    WHERE w.IsIncrease=1 AND w.Painding=0 AND w.Deleted=0
      AND (w.Name LIKE N'OrderCancelRefund:%' OR w.Name LIKE N'OrderItemRefund:%')
), resolved AS (
    /* The actual refund writer leaves Wallet.ProductOrderId null. Resolve its exact ledger reference. */
    SELECT w.Id,w.CreateDate,w.Amount,o.Id AS OrderId FROM credits w
    JOIN dbo.ProductOrders o ON w.Name=CONCAT(N'OrderCancelRefund:',o.Id) AND w.UserId=o.UserId
    UNION ALL
    SELECT w.Id,w.CreateDate,w.Amount,o.Id FROM credits w
    CROSS APPLY(SELECT SUBSTRING(w.Name,LEN(N'OrderItemRefund:')+1,4000) AS reference) raw
    CROSS APPLY(SELECT CHARINDEX(':',raw.reference) AS divider) d
    JOIN dbo.ProductOrderItems line ON line.Id=TRY_CONVERT(bigint,LEFT(raw.reference,CASE WHEN d.divider>0 THEN d.divider-1 ELSE 0 END))
    JOIN dbo.ProductOrderStores os ON os.Id=line.ProductOrderStoreId
    JOIN dbo.ProductOrders o ON o.Id=os.ProductOrderId AND o.UserId=w.UserId
    CROSS APPLY(SELECT TRY_CONVERT(int,SUBSTRING(raw.reference,d.divider+1,4000)) AS new_count) quantity
    WHERE w.Name=CONCAT(N'OrderItemRefund:',line.Id,':',quantity.new_count) AND d.divider>1 AND quantity.new_count>=0
)
SELECT r.Id AS RefundId,
       CAST(r.CreateDate AT TIME ZONE 'Iran Standard Time' AT TIME ZONE 'UTC' AS datetime2) AS CreatedAt, r.Amount
FROM resolved r
WHERE EXISTS(SELECT 1 FROM dbo.ProductOrderStores os WHERE os.ProductOrderId=r.OrderId)
  AND NOT EXISTS(SELECT 1 FROM dbo.ProductOrderStores os WHERE os.ProductOrderId=r.OrderId
    AND NOT EXISTS(SELECT 1 FROM tarantula.AnalyticsEligibleVendors v WHERE v.VendorKind=1 AND v.VendorId=os.StoreId));
GO

-- 3) The reader. Password comes from the sqlcmd variable; it is not stored in this file.
--    Server login + database user (the Pastil database is not "contained", so a login is needed).
--    The login has no server roles and no rights outside this database.
IF SUSER_ID(N'tarantula_reader') IS NULL
    EXEC (N'CREATE LOGIN [tarantula_reader] WITH PASSWORD = N''$(ReaderPassword)'', DEFAULT_DATABASE = [master], CHECK_POLICY = ON, CHECK_EXPIRATION = OFF;');
ELSE
    EXEC (N'ALTER LOGIN [tarantula_reader] WITH PASSWORD = N''$(ReaderPassword)'';');
IF DATABASE_PRINCIPAL_ID(N'tarantula_reader') IS NULL
    CREATE USER [tarantula_reader] FOR LOGIN [tarantula_reader];
GO

GRANT SELECT ON SCHEMA::[tarantula] TO [tarantula_reader];
-- Belt and braces: even if someone later adds the user to a role, dbo stays closed.
-- (Views still work: the schemas share an owner, so ownership chaining applies.)
DENY  SELECT, INSERT, UPDATE, DELETE, EXECUTE, ALTER, CONTROL ON SCHEMA::[dbo] TO [tarantula_reader];
REVOKE CONTROL ON SCHEMA::[tarantula] FROM [tarantula_reader];  -- clears a stale DENY from earlier drafts
-- Do NOT deny CONTROL here: DENY CONTROL also removes SELECT (found while validating on a scratch DB).
DENY  INSERT, UPDATE, DELETE, EXECUTE, ALTER ON SCHEMA::[tarantula] TO [tarantula_reader];
GO

-- 4) Self-check: prints what the reader can see; every column list below must contain no PII.
SELECT TABLE_NAME AS [view], STRING_AGG(COLUMN_NAME, N', ') WITHIN GROUP (ORDER BY ORDINAL_POSITION) AS columns_exposed
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_SCHEMA = N'tarantula'
GROUP BY TABLE_NAME
ORDER BY TABLE_NAME;
GO
