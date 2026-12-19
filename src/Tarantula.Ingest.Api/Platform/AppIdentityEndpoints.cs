using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.Data;
using Microsoft.Extensions.Options;
namespace Tarantula.Ingest.Api.Platform;
public static class AppIdentityEndpoints
{
    private static readonly SemaphoreSlim Capacity=new(2,2);
    public static IEndpointRouteBuilder MapAppIdentity(this IEndpointRouteBuilder app,AppAuthOptions settings,IConfiguration configuration)
    {
        var reason=settings.ConfigurationError(configuration);
        app.MapGet("/v1/app/admin/status",async(HttpContext http)=>{
            if(reason is not null)return Results.Json(new{available=false,ready=false,reason,projectId=settings.ProjectId});
            var db=http.RequestServices.GetRequiredService<AppIdentityDb>();var ready=await db.SchemaReadyAsync(http.RequestAborted);
            return Results.Json(new{available=true,ready,reason=ready?null:"app_auth_schema_missing",projectId=settings.ProjectId,capabilities=new{password=true,cookies=true,bearer=true,totp=true,recoveryCodes=true,publicRegistration=false,emailRecovery=false,externalProviders=false,perDeviceSessions=false}});
        }).RequireRateLimiting(Program.ReadRateLimitPolicy);
        if(reason is not null){app.MapMethods("/v1/app/auth/{**path}",["GET","POST"],()=>Results.Json(new{error="app_auth_unavailable"},statusCode:503)).RequireCors(AppIdentityServices.CorsPolicy);return app;}
        var group=app.MapGroup("/v1/app/auth").RequireCors(AppIdentityServices.CorsPolicy).RequireRateLimiting(AppIdentityServices.RatePolicy);
        group.AddEndpointFilter(async(context,next)=>{
            var http=context.HttpContext;var path=(http.Request.Path.Value??"").TrimEnd('/').ToLowerInvariant();
            if(new[]{"/register","/forgotpassword","/resetpassword","/resendconfirmationemail","/confirmemail"}.Any(suffix=>path.EndsWith(suffix,StringComparison.Ordinal)))return Results.Json(new{error="app_auth_email_provider_unavailable"},statusCode:503);
            foreach(var argument in context.Arguments){
                if(argument is LoginRequest login&&(login.Email is not {Length:>0 and <=254}||login.Password is not {Length:>0 and <=128}||login.TwoFactorCode?.Length>16||login.TwoFactorRecoveryCode?.Length>128))return Results.Json(new{error="invalid_app_auth_input"},statusCode:400);
                if(argument is RefreshRequest refresh&&refresh.RefreshToken is not {Length:>0 and <=16384})return Results.Json(new{error="invalid_app_auth_input"},statusCode:400);
                if(argument is InfoRequest info){if(info.NewEmail is not null)return Results.Json(new{error="app_auth_email_provider_unavailable"},statusCode:503);if(info.NewPassword?.Length>128||info.OldPassword?.Length>128)return Results.Json(new{error="invalid_app_auth_input"},statusCode:400);}
            }
            if(!await Capacity.WaitAsync(0,http.RequestAborted))return Results.Json(new{error="app_auth_busy"},statusCode:429);
            try{
                var db=http.RequestServices.GetRequiredService<AppIdentityDb>();if(!await db.SchemaReadyAsync(http.RequestAborted))return Results.Json(new{error="app_auth_schema_missing"},statusCode:503);
                var users=http.RequestServices.GetRequiredService<UserManager<AppIdentityUser>>();var login=context.Arguments.OfType<LoginRequest>().FirstOrDefault();if(login is not null){var user=await users.FindByEmailAsync(login.Email);if(user?.Disabled==true)return Results.Json(new{error="app_auth_invalid_credentials"},statusCode:401);}
                return await next(context);
            }finally{Capacity.Release();}
        });
        group.MapIdentityApi<AppIdentityUser>();
        group.MapGet("/me",async(HttpContext http,UserManager<AppIdentityUser> users)=>{var user=await users.GetUserAsync(http.User);return user is null?Results.Unauthorized():Results.Json(new{id=user.Id,projectId=user.ProjectId,email=user.Email,displayName=user.DisplayName,emailVerified=user.EmailConfirmed,twoFactorEnabled=user.TwoFactorEnabled});}).RequireAuthorization();
        group.MapPost("/logout",async(HttpContext http,UserManager<AppIdentityUser> users,SignInManager<AppIdentityUser> signIn,IOptions<IdentityOptions> options)=>{
            var revoked=false;if(await ActiveAppUserHandler.ValidAsync(http.User,users,settings,options.Value)){var user=await users.GetUserAsync(http.User);if(user is not null){var result=await users.UpdateSecurityStampAsync(user);if(!result.Succeeded)return Results.Json(new{error="app_auth_revoke_failed"},statusCode:503);revoked=true;}}
            await signIn.SignOutAsync();return Results.Json(new{ok=true,revokedAllSessions=revoked});
        });
        AppIdentityAdmin.Map(app);return app;
    }
}
