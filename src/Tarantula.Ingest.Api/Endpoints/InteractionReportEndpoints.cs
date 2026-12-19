using Tarantula.Application.Abstractions;
namespace Tarantula.Ingest.Api.Endpoints;
internal static class InteractionReportEndpoints
{
 public static IEndpointRouteBuilder MapInteractionReports(this IEndpointRouteBuilder app)
 {
  var group=app.MapGroup("/v1/analytics/interactions").RequireCors(Program.ReadCorsPolicy).RequireRateLimiting(Program.BiRateLimitPolicy);
  group.MapGet("/{kind}",async(HttpContext http,string kind,IProjectRegistry registry,IInteractionReportsReader reader,ILoggerFactory logs,CancellationToken ct)=>{
   http.Response.Headers.CacheControl="no-store";
   var key=http.Request.Headers[LiveEndpoints.ReadKeyHeader].FirstOrDefault();if(string.IsNullOrWhiteSpace(key))return Results.Unauthorized();
   var project=await registry.FindByReadKeyAsync(key,ct);if(project is null)return Results.Unauthorized();
   if(!int.TryParse(http.Request.Query["days"].FirstOrDefault()??"7",out var days)||days is not (7 or 30))return Results.BadRequest(new{error="invalid_days"});
   try{
    if(kind=="map"){
     var page=http.Request.Query["page"].ToString();
     var device=http.Request.Query["device"].FirstOrDefault()??"desktop";
     var resolution=http.Request.Query["resolution"].FirstOrDefault()??"standard";
     var origin=http.Request.Query["origin"].ToString();
     if(page.Length is <1 or >500||!page.StartsWith('/')||page.StartsWith("//",StringComparison.Ordinal)||page.Contains('?')||page.Contains('#')||page.Any(char.IsControl)
      ||device is not ("mobile" or "tablet" or "desktop")||resolution is not ("standard" or "fine"))return Results.BadRequest(new{error="invalid_interaction_query"});
     if(origin.Length>0 && (origin.Length>300 || !Uri.TryCreate(origin,UriKind.Absolute,out var site)
      || site.Scheme is not ("http" or "https") || string.IsNullOrEmpty(site.Host) || site.UserInfo.Length>0
      || !string.Equals(origin,site.GetLeftPart(UriPartial.Authority),StringComparison.OrdinalIgnoreCase)))
      return Results.BadRequest(new{error="invalid_interaction_query"});
     return Results.Ok(await reader.MapAsync(project.Id,days,page,device,ct,fine:resolution=="fine",origin:origin.ToLowerInvariant()));
    }
    if(kind is "sessions" or "friction" or "segment"){
     var session=http.Request.Query["session"].FirstOrDefault();
     var source=http.Request.Query["source"].ToString();var campaign=http.Request.Query["campaign"].ToString();var stage=http.Request.Query["stage"].ToString();
     if(session is not null&&(session.Length is <1 or >128||session.Any(value=>!char.IsAsciiLetterOrDigit(value)&&value is not ('_' or '-')))
      ||source.Length>120||campaign.Length>120||source.Any(char.IsControl)||campaign.Any(char.IsControl)
      ||stage is not ("" or "view_item" or "add_to_cart" or "begin_checkout" or "purchase" or "view_vendor" or "booking_start" or "booking_slot_selected" or "booking_payment_started" or "booking_paid"))return Results.BadRequest(new{error="invalid_interaction_query"});
     if(!int.TryParse(http.Request.Query["limit"].FirstOrDefault()??"50",out var limit)||limit is <1 or >100)return Results.BadRequest(new{error="invalid_limit"});
     var now=DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();long snapshot=now,afterTime=0;var afterKey="";
     var cursor=http.Request.Query["cursor"].ToString();
     if(cursor.Length>0){
      if(cursor.Length>2048)return Results.BadRequest(new{error="invalid_cursor"});
      try{using var document=System.Text.Json.JsonDocument.Parse(Convert.FromBase64String(cursor));var parts=document.RootElement;
       if(parts.GetArrayLength()!=3)throw new FormatException();snapshot=parts[0].GetInt64();afterTime=parts[1].GetInt64();afterKey=parts[2].GetString()??throw new FormatException();
       if(snapshot>now||snapshot<now-86400000||afterTime<0||afterKey.Length>1024)throw new FormatException();
      }catch(Exception error) when(error is FormatException or System.Text.Json.JsonException or InvalidOperationException or OverflowException){return Results.BadRequest(new{error="invalid_cursor"});}
     }
     var query=new InteractionQuery(session,source,campaign,stage,limit,snapshot,afterTime,afterKey);
     if(kind=="segment")return Results.Ok(await reader.SegmentAsync(project.Id,days,snapshot,ct));
     if(kind=="friction")return Results.Ok(await reader.FrictionAsync(project.Id,days,query,ct));
     return Results.Ok(await reader.SessionsAsync(project.Id,days,query,ct));
    }
    return Results.NotFound();
   }catch(Exception error) when(!ct.IsCancellationRequested){logs.CreateLogger("InteractionReports").LogWarning("Interaction report unavailable ({ErrorType}).",error.GetType().Name);return Results.Json(new{error="interaction_report_unavailable"},statusCode:503);}
  });return app;
 }
}
