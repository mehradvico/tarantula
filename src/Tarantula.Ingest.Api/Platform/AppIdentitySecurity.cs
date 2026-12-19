using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Options;
namespace Tarantula.Ingest.Api.Platform;
public sealed class AppIdentityClaims(UserManager<AppIdentityUser> users,IOptions<IdentityOptions> options):UserClaimsPrincipalFactory<AppIdentityUser>(users,options)
{
    protected override async Task<ClaimsIdentity> GenerateClaimsAsync(AppIdentityUser user){var identity=await base.GenerateClaimsAsync(user);identity.AddClaim(new("tk_app_project",user.ProjectId));return identity;}
}
public sealed class ActiveAppUserRequirement:IAuthorizationRequirement {}
public sealed class ActiveAppUserHandler(UserManager<AppIdentityUser> users,AppAuthOptions configuration,IOptions<IdentityOptions> options):AuthorizationHandler<ActiveAppUserRequirement>
{
    protected override async Task HandleRequirementAsync(AuthorizationHandlerContext context,ActiveAppUserRequirement requirement)
    {if(await ValidAsync(context.User,users,configuration,options.Value))context.Succeed(requirement);}
    public static async Task<bool> ValidAsync(ClaimsPrincipal principal,UserManager<AppIdentityUser> users,AppAuthOptions configuration,IdentityOptions options)
    {
        if(principal.Identity?.IsAuthenticated!=true||principal.FindFirstValue("tk_app_project")!=configuration.ProjectId)return false;
        var user=await users.GetUserAsync(principal);if(user is null||user.ProjectId!=configuration.ProjectId||user.Disabled||!user.EmailConfirmed)return false;
        return string.Equals(principal.FindFirstValue(options.ClaimsIdentity.SecurityStampClaimType),await users.GetSecurityStampAsync(user),StringComparison.Ordinal);
    }
}
public sealed class DisabledAppEmailSender:IEmailSender<AppIdentityUser>
{
    public Task SendConfirmationLinkAsync(AppIdentityUser user,string email,string confirmationLink)=>Task.FromException(new NotSupportedException("App email provider is not configured."));
    public Task SendPasswordResetLinkAsync(AppIdentityUser user,string email,string resetLink)=>Task.FromException(new NotSupportedException("App email provider is not configured."));
    public Task SendPasswordResetCodeAsync(AppIdentityUser user,string email,string resetCode)=>Task.FromException(new NotSupportedException("App email provider is not configured."));
}
