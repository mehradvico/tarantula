/* Tarantula: add the user's display name to the read-only Users view (2026-11-16).
   Run ONCE on pastil_db with an admin login, BEFORE deploying the new Tarantula API.
   Re-runnable. Installs the Users view and, on the modern Pastil schema, the management report's free-text answers view. */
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
