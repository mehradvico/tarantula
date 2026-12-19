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
