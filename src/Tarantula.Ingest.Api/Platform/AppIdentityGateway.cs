using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Http.Features;
using System.Data.Common;
using System.Security.Cryptography;
using System.Text;
using Tarantula.Application.Abstractions;
namespace Tarantula.Ingest.Api.Platform;
public static class AppIdentityGateway
{
    public const string AdminHeader="X-Tarantula-App-Admin-Key";
    public static bool ValidAdminKey(HttpContext http,AppAuthOptions settings){var value=http.Request.Headers[AdminHeader].FirstOrDefault();return settings.AdminKey.Length>=32&&value is {Length:>0 and <=256}&&CryptographicOperations.FixedTimeEquals(SHA256.HashData(Encoding.UTF8.GetBytes(value)),SHA256.HashData(Encoding.UTF8.GetBytes(settings.AdminKey)));}
    public static IApplicationBuilder UseAppIdentityGateway(this IApplicationBuilder app,AppAuthOptions settings)=>app.Use(async(http,next)=>{
        if(!http.Request.Path.StartsWithSegments("/v1/app")){await next(http);return;}
        var limit=http.Features.Get<IHttpMaxRequestBodySizeFeature>();if(limit is {IsReadOnly:false})limit.MaxRequestBodySize=8192;
        http.Response.Headers.CacheControl="no-store";http.Response.Headers.Pragma="no-cache";http.Response.Headers.XContentTypeOptions="nosniff";
        if(http.Request.Path.StartsWithSegments("/v1/app/admin"))
        {if(!ValidAdminKey(http,settings)||http.Request.Headers.ContainsKey("Origin")){http.Response.StatusCode=401;await http.Response.WriteAsJsonAsync(new{error="app_auth_admin_key_required"});return;}}
        else if(http.Request.Path.StartsWithSegments("/v1/app/auth"))
        {
            if(HttpMethods.IsOptions(http.Request.Method)){await next(http);return;}
            var key=http.Request.Headers["X-Tarantula-Key"].FirstOrDefault()??http.Request.Query["k"].FirstOrDefault();
            if(string.IsNullOrWhiteSpace(key)||key.Length>200){http.Response.StatusCode=401;await http.Response.WriteAsJsonAsync(new{error="app_auth_project_key_required"});return;}
            var project=await http.RequestServices.GetRequiredService<IProjectRegistry>().FindByWriteKeyAsync(key,http.RequestAborted);var origin=http.Request.Headers.Origin.FirstOrDefault();
            if(project is null||project.Id!=settings.ProjectId){http.Response.StatusCode=401;await http.Response.WriteAsJsonAsync(new{error="app_auth_project_key_invalid"});return;}
            if(origin is not null&&(!project.AllowsOrigin(origin)||!settings.AllowedOrigins.Contains(origin,StringComparer.Ordinal))){http.Response.StatusCode=403;await http.Response.WriteAsJsonAsync(new{error="app_auth_origin_denied"});return;}
            if(http.Request.ContentLength>8192){http.Response.StatusCode=413;return;}
            if(HttpMethods.IsPost(http.Request.Method)&&!http.Request.HasJsonContentType()){http.Response.StatusCode=415;return;}
        }
        try{await next(http);}catch(Exception error) when(!http.RequestAborted.IsCancellationRequested&&(error is DbException or DbUpdateException or TimeoutException))
        {if(http.Response.HasStarted)throw;http.RequestServices.GetRequiredService<ILogger<AppAuthOptions>>().LogWarning("App identity storage unavailable ({ErrorType}).",error.GetType().Name);http.Response.Clear();http.Response.Headers.CacheControl="no-store";http.Response.StatusCode=503;await http.Response.WriteAsJsonAsync(new{error="app_auth_store_unavailable"});}
    });
}
