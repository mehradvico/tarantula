using System.Data;
using System.Net.Mail;
using System.Security.Cryptography;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
namespace Tarantula.Ingest.Api.Platform;
public static class AppIdentityAdmin
{
    public sealed record Change(string Operation,string? Id,string? ExpectedVersion,string? Email,string? DisplayName,bool EmailVerified=false);
    private static object View(AppIdentityUser user)=>new{id=user.Id,email=user.Email,displayName=user.DisplayName,disabled=user.Disabled,emailVerified=user.EmailConfirmed,twoFactorEnabled=user.TwoFactorEnabled,version=user.ConcurrencyStamp,createdAt=user.CreatedAt,updatedAt=user.UpdatedAt,lockoutEnd=user.LockoutEnd};
    public static void Map(IEndpointRouteBuilder app)
    {
        app.MapGet("/v1/app/admin/users",async(HttpContext http,AppIdentityDb db)=>{
            if(!await db.SchemaReadyAsync(http.RequestAborted))return Results.Json(new{error="app_auth_schema_missing"},statusCode:503);
            var search=http.Request.Query["search"].ToString().Trim();if(search.Length>100||!int.TryParse(http.Request.Query["page"].FirstOrDefault()??"1",out var page)||page is <1 or >100)return Results.Json(new{error="invalid_app_auth_query"},statusCode:400);
            var query=db.Users.AsNoTracking();if(search.Length>0)query=query.Where(user=>(user.Email!=null&&user.Email.Contains(search))||user.DisplayName.Contains(search));var total=await query.CountAsync(http.RequestAborted);var rows=await query.OrderBy(user=>user.CreatedAt).ThenBy(user=>user.Id).Skip((page-1)*25).Take(25).ToListAsync(http.RequestAborted);
            return Results.Json(new{page,pageSize=25,total,users=rows.Select(View)});
        }).RequireRateLimiting(Program.ReadRateLimitPolicy);
        app.MapGet("/v1/app/admin/audit",async(AppIdentityDb db,CancellationToken ct)=>Results.Json(await db.Audit.AsNoTracking().OrderByDescending(row=>row.At).Take(100).Select(row=>new{row.Id,row.UserId,row.Action,row.Actor,row.At}).ToListAsync(ct))).RequireRateLimiting(Program.ReadRateLimitPolicy);
        app.MapPost("/v1/app/admin/users",ChangeUser).RequireRateLimiting(Program.BiRateLimitPolicy);
    }
    private static async Task<IResult> ChangeUser(HttpContext http,Change body,AppIdentityDb db,UserManager<AppIdentityUser> users,AppAuthOptions settings,CancellationToken ct)
    {
        if(http.Request.ContentLength>8192||!new[]{"create","disable","enable","unlock","revoke","confirm-email","reset-password","reset-mfa"}.Contains(body.Operation))return Results.Json(new{error="invalid_app_auth_input"},statusCode:400);
        if(!await db.SchemaReadyAsync(ct))return Results.Json(new{error="app_auth_schema_missing"},statusCode:503);
        await using var transaction=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);AppIdentityUser? user;string? temporaryPassword=null;IdentityResult result;
        if(body.Operation=="create")
        {
            if(body.Email is not {Length:>2 and <=254}||body.Email.Trim()!=body.Email||!MailAddress.TryCreate(body.Email,out var address)||address.Address!=body.Email||body.DisplayName is not {Length:>0 and <=80}||body.DisplayName.Any(char.IsControl)||body.DisplayName.Contains('<')||body.DisplayName.Contains('>'))return Results.Json(new{error="invalid_app_auth_input"},statusCode:400);
            if(await db.Users.CountAsync(ct)>=1000)return Results.Json(new{error="app_auth_user_limit"},statusCode:409);
            temporaryPassword=Convert.ToBase64String(RandomNumberGenerator.GetBytes(24));user=new(){ProjectId=settings.ProjectId,UserName=body.Email,Email=body.Email,DisplayName=body.DisplayName,EmailConfirmed=body.EmailVerified};result=await users.CreateAsync(user,temporaryPassword);
        }
        else
        {
            if(body.Id is null||body.Id.Length>36||body.ExpectedVersion is null||body.ExpectedVersion.Length>128)return Results.Json(new{error="invalid_app_auth_input"},statusCode:400);user=await users.FindByIdAsync(body.Id);if(user is null)return Results.NotFound();if(user.ConcurrencyStamp!=body.ExpectedVersion)return Results.Json(new{error="app_auth_version_conflict"},statusCode:409);
            switch(body.Operation){
                case "disable":user.Disabled=true;break;case "enable":user.Disabled=false;break;
                case "confirm-email":user.EmailConfirmed=true;break;
                case "unlock":user.LockoutEnd=null;user.AccessFailedCount=0;break;
                case "reset-password":temporaryPassword=Convert.ToBase64String(RandomNumberGenerator.GetBytes(24));var token=await users.GeneratePasswordResetTokenAsync(user);result=await users.ResetPasswordAsync(user,token,temporaryPassword);if(!result.Succeeded)return Failed(result);break;
                case "reset-mfa":result=await users.SetTwoFactorEnabledAsync(user,false);if(!result.Succeeded)return Failed(result);result=await users.ResetAuthenticatorKeyAsync(user);if(!result.Succeeded)return Failed(result);await users.GenerateNewTwoFactorRecoveryCodesAsync(user,0);break;
            }
            user.UpdatedAt=DateTimeOffset.UtcNow;result=await users.UpdateSecurityStampAsync(user);
        }
        if(!result.Succeeded)return Failed(result);
        var actor=http.Request.Headers["X-Tarantula-Actor"].FirstOrDefault();if(actor is null||actor.Length>40||actor.Any(value=>!char.IsAsciiDigit(value)))actor="service";
        db.Audit.Add(new(){ProjectId=settings.ProjectId,UserId=user.Id,Action=body.Operation,Actor=actor});await db.SaveChangesAsync(ct);var stale=await db.Audit.OrderByDescending(row=>row.At).ThenByDescending(row=>row.Id).Skip(1000).ToListAsync(ct);if(stale.Count>0){db.Audit.RemoveRange(stale);await db.SaveChangesAsync(ct);}await transaction.CommitAsync(ct);
        return Results.Json(new{user=View(user),temporaryPassword});
    }
    private static IResult Failed(IdentityResult result)=>Results.Json(new{error=result.Errors.Any(error=>error.Code=="ConcurrencyFailure")?"app_auth_version_conflict":"app_auth_user_change_failed",codes=result.Errors.Select(error=>error.Code)},statusCode:409);
}
