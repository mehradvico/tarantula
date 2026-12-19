using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
namespace Tarantula.Ingest.Api.Platform;
public sealed class AppIdentityUser:IdentityUser
{
    public string ProjectId{get;set;}="";
    public string DisplayName{get;set;}="";
    public bool Disabled{get;set;}
    public DateTimeOffset CreatedAt{get;set;}=DateTimeOffset.UtcNow;
    public DateTimeOffset UpdatedAt{get;set;}=DateTimeOffset.UtcNow;
}
public sealed class AppIdentityAudit
{
    public Guid Id{get;set;}=Guid.NewGuid();
    public string ProjectId{get;set;}="";
    public string UserId{get;set;}="";
    public string Action{get;set;}="";
    public string Actor{get;set;}="";
    public DateTimeOffset At{get;set;}=DateTimeOffset.UtcNow;
}
public sealed class AppIdentityDb(DbContextOptions<AppIdentityDb> options,AppAuthOptions configuration):IdentityDbContext<AppIdentityUser>(options)
{
    public string ProjectId=>configuration.ProjectId;
    public DbSet<AppIdentityAudit> Audit=>Set<AppIdentityAudit>();
    protected override void OnModelCreating(ModelBuilder model)
    {
        base.OnModelCreating(model);model.HasDefaultSchema("app_auth");
        model.Entity<AppIdentityUser>(row=>{row.ToTable("Users");row.Property(x=>x.Id).HasMaxLength(36);row.Property(x=>x.PasswordHash).HasMaxLength(1024);row.Property(x=>x.SecurityStamp).HasMaxLength(256);row.Property(x=>x.ConcurrencyStamp).HasMaxLength(128);row.Property(x=>x.ProjectId).HasMaxLength(80);row.Property(x=>x.DisplayName).HasMaxLength(80);row.HasQueryFilter(x=>x.ProjectId==ProjectId);});
        model.Entity<IdentityRole>().ToTable("Roles");model.Entity<IdentityUserRole<string>>().ToTable("UserRoles");model.Entity<IdentityUserClaim<string>>().ToTable("UserClaims");model.Entity<IdentityUserLogin<string>>().ToTable("UserLogins");model.Entity<IdentityUserToken<string>>().ToTable("UserTokens");model.Entity<IdentityRoleClaim<string>>().ToTable("RoleClaims");
        model.Entity<IdentityRole>(row=>{row.Property(x=>x.Id).HasMaxLength(36);row.Property(x=>x.ConcurrencyStamp).HasMaxLength(128);});
        model.Entity<IdentityUserRole<string>>(row=>{row.Property(x=>x.UserId).HasMaxLength(36);row.Property(x=>x.RoleId).HasMaxLength(36);});
        model.Entity<IdentityUserClaim<string>>().Property(x=>x.UserId).HasMaxLength(36);
        model.Entity<IdentityRoleClaim<string>>().Property(x=>x.RoleId).HasMaxLength(36);
        model.Entity<IdentityUserLogin<string>>(row=>{row.Property(x=>x.UserId).HasMaxLength(36);row.Property(x=>x.LoginProvider).HasMaxLength(128);row.Property(x=>x.ProviderKey).HasMaxLength(128);});
        model.Entity<IdentityUserToken<string>>(row=>{row.Property(x=>x.UserId).HasMaxLength(36);row.Property(x=>x.LoginProvider).HasMaxLength(128);row.Property(x=>x.Name).HasMaxLength(128);});
        model.Entity<AppIdentityAudit>(row=>{row.ToTable("Audit");row.HasKey(x=>x.Id);row.Property(x=>x.ProjectId).HasMaxLength(80);row.Property(x=>x.UserId).HasMaxLength(36);row.Property(x=>x.Action).HasMaxLength(40);row.Property(x=>x.Actor).HasMaxLength(40);row.HasIndex(x=>new{x.ProjectId,x.At});row.HasQueryFilter(x=>x.ProjectId==ProjectId);});
    }
    public override Task<int> SaveChangesAsync(CancellationToken ct=default){foreach(var entry in ChangeTracker.Entries<AppIdentityUser>().Where(row=>row.State is EntityState.Added or EntityState.Modified)){if(entry.Entity.ProjectId!=ProjectId)throw new InvalidOperationException("App identity project mismatch.");if(entry.State==EntityState.Modified)entry.Entity.UpdatedAt=DateTimeOffset.UtcNow;}return base.SaveChangesAsync(ct);}
    public async Task<bool> SchemaReadyAsync(CancellationToken ct)
    {
        await Database.OpenConnectionAsync(ct);await using var command=Database.GetDbConnection().CreateCommand();command.CommandTimeout=5;command.CommandText="SELECT CASE WHEN OBJECT_ID(N'app_auth.Users',N'U') IS NOT NULL AND OBJECT_ID(N'app_auth.Roles',N'U') IS NOT NULL AND OBJECT_ID(N'app_auth.UserRoles',N'U') IS NOT NULL AND OBJECT_ID(N'app_auth.UserClaims',N'U') IS NOT NULL AND OBJECT_ID(N'app_auth.RoleClaims',N'U') IS NOT NULL AND OBJECT_ID(N'app_auth.UserLogins',N'U') IS NOT NULL AND OBJECT_ID(N'app_auth.UserTokens',N'U') IS NOT NULL AND OBJECT_ID(N'app_auth.Audit',N'U') IS NOT NULL AND COL_LENGTH(N'app_auth.Users',N'ProjectId')=160 AND COL_LENGTH(N'app_auth.Users',N'Disabled') IS NOT NULL THEN 1 ELSE 0 END";return Convert.ToInt32(await command.ExecuteScalarAsync(ct),System.Globalization.CultureInfo.InvariantCulture)==1;
    }
}
