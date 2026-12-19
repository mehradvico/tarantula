-- SOURCE ONLY. Run manually against a NEW dedicated SQL Server database after review.
-- Never run against Pastil. Runtime account: CRUD on app_auth only; no DDL/db_owner.
SET XACT_ABORT ON;
IF DB_NAME() NOT LIKE N'TarantulaAuth[_]%'
    THROW 51000, 'A dedicated TarantulaAuth_ database is required.', 1;
BEGIN TRANSACTION;
IF SCHEMA_ID(N'app_auth') IS NULL EXEC(N'CREATE SCHEMA app_auth');
IF OBJECT_ID(N'app_auth.Users',N'U') IS NULL
BEGIN
 CREATE TABLE app_auth.Users (
  Id nvarchar(36) NOT NULL CONSTRAINT PK_AppAuthUsers PRIMARY KEY,
  ProjectId nvarchar(80) NOT NULL, DisplayName nvarchar(80) NOT NULL,
  Disabled bit NOT NULL, CreatedAt datetimeoffset NOT NULL, UpdatedAt datetimeoffset NOT NULL,
  UserName nvarchar(256) NULL, NormalizedUserName nvarchar(256) NULL,
  Email nvarchar(256) NULL, NormalizedEmail nvarchar(256) NULL, EmailConfirmed bit NOT NULL,
  PasswordHash nvarchar(1024) NULL, SecurityStamp nvarchar(256) NULL, ConcurrencyStamp nvarchar(128) NULL,
  PhoneNumber nvarchar(max) NULL, PhoneNumberConfirmed bit NOT NULL, TwoFactorEnabled bit NOT NULL,
  LockoutEnd datetimeoffset NULL, LockoutEnabled bit NOT NULL, AccessFailedCount int NOT NULL
 );
 CREATE UNIQUE INDEX UserNameIndex ON app_auth.Users(NormalizedUserName) WHERE NormalizedUserName IS NOT NULL;
 CREATE INDEX EmailIndex ON app_auth.Users(NormalizedEmail);
END;
IF OBJECT_ID(N'app_auth.Roles',N'U') IS NULL
BEGIN
 CREATE TABLE app_auth.Roles(Id nvarchar(36) NOT NULL CONSTRAINT PK_AppAuthRoles PRIMARY KEY,Name nvarchar(256) NULL,NormalizedName nvarchar(256) NULL,ConcurrencyStamp nvarchar(128) NULL);
 CREATE UNIQUE INDEX RoleNameIndex ON app_auth.Roles(NormalizedName) WHERE NormalizedName IS NOT NULL;
END;
IF OBJECT_ID(N'app_auth.UserRoles',N'U') IS NULL
BEGIN
 CREATE TABLE app_auth.UserRoles(UserId nvarchar(36) NOT NULL,RoleId nvarchar(36) NOT NULL,CONSTRAINT PK_AppAuthUserRoles PRIMARY KEY(UserId,RoleId),CONSTRAINT FK_AppAuthUserRoles_Users FOREIGN KEY(UserId) REFERENCES app_auth.Users(Id) ON DELETE CASCADE,CONSTRAINT FK_AppAuthUserRoles_Roles FOREIGN KEY(RoleId) REFERENCES app_auth.Roles(Id) ON DELETE CASCADE);
 CREATE INDEX IX_UserRoles_RoleId ON app_auth.UserRoles(RoleId);
END;
IF OBJECT_ID(N'app_auth.UserClaims',N'U') IS NULL
BEGIN
 CREATE TABLE app_auth.UserClaims(Id int IDENTITY NOT NULL CONSTRAINT PK_AppAuthUserClaims PRIMARY KEY,UserId nvarchar(36) NOT NULL,ClaimType nvarchar(max) NULL,ClaimValue nvarchar(max) NULL,CONSTRAINT FK_AppAuthUserClaims_Users FOREIGN KEY(UserId) REFERENCES app_auth.Users(Id) ON DELETE CASCADE);
 CREATE INDEX IX_UserClaims_UserId ON app_auth.UserClaims(UserId);
END;
IF OBJECT_ID(N'app_auth.RoleClaims',N'U') IS NULL
BEGIN
 CREATE TABLE app_auth.RoleClaims(Id int IDENTITY NOT NULL CONSTRAINT PK_AppAuthRoleClaims PRIMARY KEY,RoleId nvarchar(36) NOT NULL,ClaimType nvarchar(max) NULL,ClaimValue nvarchar(max) NULL,CONSTRAINT FK_AppAuthRoleClaims_Roles FOREIGN KEY(RoleId) REFERENCES app_auth.Roles(Id) ON DELETE CASCADE);
 CREATE INDEX IX_RoleClaims_RoleId ON app_auth.RoleClaims(RoleId);
END;
IF OBJECT_ID(N'app_auth.UserLogins',N'U') IS NULL
BEGIN
 CREATE TABLE app_auth.UserLogins(LoginProvider nvarchar(128) NOT NULL,ProviderKey nvarchar(128) NOT NULL,ProviderDisplayName nvarchar(max) NULL,UserId nvarchar(36) NOT NULL,CONSTRAINT PK_AppAuthUserLogins PRIMARY KEY(LoginProvider,ProviderKey),CONSTRAINT FK_AppAuthUserLogins_Users FOREIGN KEY(UserId) REFERENCES app_auth.Users(Id) ON DELETE CASCADE);
 CREATE INDEX IX_UserLogins_UserId ON app_auth.UserLogins(UserId);
END;
IF OBJECT_ID(N'app_auth.UserTokens',N'U') IS NULL
 CREATE TABLE app_auth.UserTokens(UserId nvarchar(36) NOT NULL,LoginProvider nvarchar(128) NOT NULL,Name nvarchar(128) NOT NULL,Value nvarchar(max) NULL,CONSTRAINT PK_AppAuthUserTokens PRIMARY KEY(UserId,LoginProvider,Name),CONSTRAINT FK_AppAuthUserTokens_Users FOREIGN KEY(UserId) REFERENCES app_auth.Users(Id) ON DELETE CASCADE);
IF OBJECT_ID(N'app_auth.Audit',N'U') IS NULL
BEGIN
 CREATE TABLE app_auth.Audit(Id uniqueidentifier NOT NULL CONSTRAINT PK_AppAuthAudit PRIMARY KEY,ProjectId nvarchar(80) NOT NULL,UserId nvarchar(36) NOT NULL,Action nvarchar(40) NOT NULL,Actor nvarchar(40) NOT NULL,At datetimeoffset NOT NULL);
 CREATE INDEX IX_Audit_ProjectId_At ON app_auth.Audit(ProjectId,At);
END;
COMMIT;
