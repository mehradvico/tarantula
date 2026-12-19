using Microsoft.AspNetCore.Authentication.BearerToken;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
namespace Tarantula.Ingest.Api.Platform;
public static class AppIdentityServices
{
    public const string CorsPolicy="app-identity";
    public const string RatePolicy="app-identity-rate";
    public static AppAuthOptions AddAppIdentity(this IServiceCollection services,IConfiguration configuration)
    {
        var settings=new AppAuthOptions();configuration.GetSection(AppAuthOptions.Section).Bind(settings);services.AddSingleton(settings);
        services.AddCors(options=>options.AddPolicy(CorsPolicy,policy=>{policy.WithOrigins(settings.AllowedOrigins).WithMethods("GET","POST","OPTIONS").WithHeaders("Content-Type","Authorization","X-Tarantula-Key").AllowCredentials();}));
        if(settings.ConfigurationError(configuration) is not null)return settings;
        services.AddDataProtection().SetApplicationName("Tarantula.AppIdentity."+settings.ProjectId).PersistKeysToFileSystem(new DirectoryInfo(settings.KeyDirectory));
        services.AddDbContext<AppIdentityDb>(options=>options.UseSqlServer(settings.BoundedConnectionString(),sql=>sql.CommandTimeout(10)));
        services.AddIdentityApiEndpoints<AppIdentityUser>(options=>{
            options.Stores.MaxLengthForKeys=128;options.User.RequireUniqueEmail=true;options.SignIn.RequireConfirmedEmail=true;options.Password.RequiredLength=15;options.Password.RequireDigit=false;options.Password.RequireNonAlphanumeric=false;options.Password.RequireLowercase=false;options.Password.RequireUppercase=false;
            options.Lockout.MaxFailedAccessAttempts=5;options.Lockout.DefaultLockoutTimeSpan=TimeSpan.FromMinutes(15);
        }).AddEntityFrameworkStores<AppIdentityDb>().AddClaimsPrincipalFactory<AppIdentityClaims>();
        services.AddTransient<IEmailSender<AppIdentityUser>,DisabledAppEmailSender>();
        services.Configure<BearerTokenOptions>(IdentityConstants.BearerScheme,options=>{options.BearerTokenExpiration=TimeSpan.FromMinutes(15);options.RefreshTokenExpiration=TimeSpan.FromDays(7);});
        services.ConfigureApplicationCookie(options=>{options.Cookie.Name="tk_app_auth_"+settings.ProjectId;options.Cookie.Path="/v1/app/auth";options.Cookie.HttpOnly=true;options.Cookie.SecurePolicy=CookieSecurePolicy.Always;options.Cookie.SameSite=SameSiteMode.Strict;options.ExpireTimeSpan=TimeSpan.FromDays(7);options.SlidingExpiration=false;options.Events.OnRedirectToLogin=context=>{context.Response.StatusCode=401;return Task.CompletedTask;};options.Events.OnRedirectToAccessDenied=context=>{context.Response.StatusCode=403;return Task.CompletedTask;};});
        foreach(var scheme in new[]{IdentityConstants.TwoFactorUserIdScheme,IdentityConstants.TwoFactorRememberMeScheme})services.Configure<Microsoft.AspNetCore.Authentication.Cookies.CookieAuthenticationOptions>(scheme,options=>{options.Cookie.Name="tk_app_mfa_"+(scheme==IdentityConstants.TwoFactorUserIdScheme?"challenge_":"remember_")+settings.ProjectId;options.Cookie.Path="/v1/app/auth";options.Cookie.HttpOnly=true;options.Cookie.SecurePolicy=CookieSecurePolicy.Always;options.Cookie.SameSite=SameSiteMode.Strict;});
        services.AddScoped<IAuthorizationHandler,ActiveAppUserHandler>();services.AddAuthorization(options=>{options.DefaultPolicy=new AuthorizationPolicyBuilder().RequireAuthenticatedUser().AddRequirements(new ActiveAppUserRequirement()).Build();});
        return settings;
    }
}
