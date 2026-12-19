using System.Data.Common;
using ClickHouse.Client.ADO;
using Microsoft.Extensions.Options;
using Tarantula.Application.Abstractions;
namespace Tarantula.Infrastructure.ClickHouse;
internal sealed class ClickHouseInteractionReader(IHttpClientFactory http,IOptions<ClickHouseOptions> options):IInteractionReportsReader
{
 private ClickHouseConnection Connection()=>new(options.Value.ConnectionString,http.CreateClient(ClickHouseEventStore.HttpClientName));
 private string Table=>ClickHouseSchema.EventsTable(options.Value);
 private static DbCommand Command(ClickHouseConnection connection,string sql,string project,int days)
 {
  var cmd=connection.CreateCommand();cmd.CommandText=sql;cmd.CommandTimeout=15;
  Add(cmd,"project",project);Add(cmd,"days",(uint)days);return cmd;
 }
 private static void Add(DbCommand command,string name,object value){var p=command.CreateParameter();p.ParameterName=name;p.Value=value;command.Parameters.Add(p);}
 private const string Limits=" SETTINGS max_execution_time=15,max_memory_usage=67108864,max_threads=1";
 public async Task<InteractionMap> MapAsync(string project,int days,string page,string device,CancellationToken ct,bool fine=false,string origin="")
 {
  using var connection=Connection();await connection.OpenAsync(ct);
  var viewport=device=="mobile"?"vw>0 AND vw<768":device=="tablet"?"vw>=768 AND vw<1200":"vw>=1200";
  var (columns, rowCount) = fine ? (40, 60) : (20, 30);
  var cells=new List<InteractionCell>();
  using(var command=Command(connection,$$"""
   WITH if(isValidJSON(properties),properties,'{}') AS p,
    toFloat64OrNull(JSONExtractRaw(p,'x')) AS x, toFloat64OrNull(JSONExtractRaw(p,'y')) AS y,
    toFloat64OrNull(JSONExtractRaw(p,'pageWidth')) AS w, toFloat64OrNull(JSONExtractRaw(p,'pageHeight')) AS h,
    toFloat64OrNull(JSONExtractRaw(p,'viewportWidth')) AS vw
   SELECT toUInt8(floor(x/w*{{columns}})) AS cx, toUInt8(floor(y/h*{{rowCount}})) AS cy, uniqExact(id)
   FROM {{Table}}
   WHERE project_id={project:String} AND received_at>=now64(3)-toIntervalDay({days:UInt32})
    AND consent IN (2,3) AND name='$click' AND isNotNull(url) AND path(assumeNotNull(url))={page:String}
    AND ({origin:String}='' OR startsWith(assumeNotNull(url),concat({origin:String},'/')))
    AND {{viewport}} AND w>0 AND h>0 AND w<=100000 AND h<=100000 AND x>=0 AND y>=0 AND x<w AND y<h
   GROUP BY cx,cy ORDER BY cy,cx
   """+Limits,project,days))
  {
   Add(command,"page",page);
   Add(command,"origin",origin);
   using var rows=await command.ExecuteReaderAsync(ct);
   while(await rows.ReadAsync(ct))
    cells.Add(new(Convert.ToInt32(rows.GetValue(0)),Convert.ToInt32(rows.GetValue(1)),Convert.ToInt64(rows.GetValue(2))));
  }
  // Scroll events do not carry viewportWidth, so show their separate all-device scope explicitly.
  var deepest=new Dictionary<int,long>();
  using(var command=Command(connection,$$"""
   SELECT reached,count() FROM (
    WITH JSONExtractInt(if(isValidJSON(properties),properties,'{}'),'depth') AS depth
    SELECT session_id,max(depth) AS reached
    FROM {{Table}} WHERE project_id={project:String} AND received_at>=now64(3)-toIntervalDay({days:UInt32})
     AND consent IN (2,3) AND name='$scroll' AND session_id!='' AND isNotNull(url) AND path(assumeNotNull(url))={page:String}
     AND ({origin:String}='' OR startsWith(assumeNotNull(url),concat({origin:String},'/')))
     AND depth IN (25,50,75,100)
    GROUP BY session_id
   ) GROUP BY reached
   """+Limits,project,days))
  {
   Add(command,"page",page);
   Add(command,"origin",origin);
   using var rows=await command.ExecuteReaderAsync(ct);
   while(await rows.ReadAsync(ct)) deepest.Add(Convert.ToInt32(rows.GetValue(0)),Convert.ToInt64(rows.GetValue(1)));
  }
  var scroll=new List<ScrollDepth>();
  if(deepest.Count>0)
   foreach(var depth in new[]{25,50,75,100})
    scroll.Add(new(depth,deepest.Where(pair=>pair.Key>=depth).Sum(pair=>pair.Value)));
  return new(days,page,device,cells,scroll,columns,rowCount,origin);
 }
 private static string Cursor(long snapshot,long time,string key)=>Convert.ToBase64String(System.Text.Json.JsonSerializer.SerializeToUtf8Bytes(new object[]{snapshot,time,key}));
 private static void QueryParameters(DbCommand cmd,InteractionQuery q){Add(cmd,"snapshot",q.Snapshot);Add(cmd,"afterTime",q.AfterTime);Add(cmd,"afterKey",q.AfterKey);Add(cmd,"source",q.Source);Add(cmd,"campaign",q.Campaign);Add(cmd,"stage",q.Stage);Add(cmd,"limit",(uint)(q.Limit+1));}
 private string Window=> $"FROM {Table} WHERE project_id={{project:String}} AND received_at>=fromUnixTimestamp64Milli({{snapshot:Int64}})-toIntervalDay({{days:UInt32}}) AND received_at<=fromUnixTimestamp64Milli({{snapshot:Int64}}) AND consent IN (2,3)";
 public async Task<ActivityReport> SessionsAsync(string project,int days,InteractionQuery q,CancellationToken ct)
 {
  using var connection=Connection();await connection.OpenAsync(ct);
  if(q.Session is not null){
   var events=new List<SessionActivity>();
   using var command=Command(connection,$$"""
    SELECT toString(occurred_at,'UTC'),name,if(isNull(url),'',path(assumeNotNull(url))),toString(id)
    {{Window}} AND session_id={session:String} AND name NOT IN ('$heartbeat','$page_engagement')
    AND (toUnixTimestamp64Milli(occurred_at),toString(id))>({afterTime:Int64},{afterKey:String})
    ORDER BY occurred_at,toString(id) LIMIT {limit:UInt32}
    """+Limits,project,days);QueryParameters(command,q);Add(command,"session",q.Session);
   using var rows=await command.ExecuteReaderAsync(ct);while(await rows.ReadAsync(ct))events.Add(new(rows.GetString(0),rows.GetString(1),rows.GetString(2),rows.GetString(3)));
   var more=events.Count>q.Limit;var page=events.Take(q.Limit).ToArray();var last=page.LastOrDefault();
   return new(days,[],page,more,more&&last is not null?Cursor(q.Snapshot,DateTimeOffset.Parse(last.At+"Z",System.Globalization.CultureInfo.InvariantCulture).ToUnixTimeMilliseconds(),last.Id):null,Snapshot:q.Snapshot);
  }
  // Attribute the whole session once before filtering. Do not filter events before aggregation.
  var grouped=$$"""
   WITH grouped AS (
    SELECT session_id,min(occurred_at) AS first_at,max(occurred_at) AS last_at,countIf(name NOT IN ('$heartbeat','$page_engagement')) AS events,
     argMinIf(ifNull(url,''),tuple(received_at,occurred_at,id),name='$pageview') AS landing,
     argMinIf(ifNull(referrer,''),tuple(received_at,occurred_at,id),name='$pageview') AS referral,
     argMinIf(JSONExtractString(if(isValidJSON(properties),properties,'{}'),'utm_source'),tuple(received_at,occurred_at,id),name='$campaign') AS event_source,
     argMinIf(JSONExtractString(if(isValidJSON(properties),properties,'{}'),'utm_campaign'),tuple(received_at,occurred_at,id),name='$campaign') AS event_campaign,
     countIf(multiIf(
      name IN ('view_item','product_view'),'view_item',
      name IN ('begin_checkout','checkout_started'),'begin_checkout',
      name IN ('view_vendor','view_service','service_view','vendor_view'),'view_vendor',
      name IN ('booking_start','booking_started','begin_booking'),'booking_start',
      name IN ('booking_slot_selected','select_slot','select_booking_time'),'booking_slot_selected',
      name IN ('booking_payment_started','begin_booking_payment'),'booking_payment_started',name)={stage:String}) AS stage_events
    {{Window}} AND session_id!='' GROUP BY session_id
   ), attributed AS (
    SELECT *,if(event_source!='',event_source,substringUTF8(decodeURLFormComponent(extractURLParameter(landing,'utm_source')),1,120)) AS utm_source,
     if(event_campaign!='',event_campaign,substringUTF8(decodeURLFormComponent(extractURLParameter(landing,'utm_campaign')),1,120)) AS utm_campaign,
     if(domainWithoutWWW(referral)!=domainWithoutWWW(landing),domainWithoutWWW(referral),'') AS external_referrer
    FROM grouped
   ), filtered AS (
    SELECT *,if(utm_source!='',utm_source,if(external_referrer!='',external_referrer,'(direct)')) AS source,
     if(utm_source!='' AND utm_campaign!='',utm_campaign,'(not set)') AS campaign FROM attributed
    WHERE ({source:String}='' OR source={source:String}) AND ({campaign:String}='' OR campaign={campaign:String}) AND ({stage:String}='' OR stage_events>0)
   )
   """;
  long total;
  using(var count=Command(connection,grouped+" SELECT count() FROM filtered"+Limits,project,days)){QueryParameters(count,q);using var counts=await count.ExecuteReaderAsync(ct);await counts.ReadAsync(ct);total=Convert.ToInt64(counts.GetValue(0));}
  var sessions=new List<ActivitySession>();
  using(var command=Command(connection,grouped+" SELECT session_id,toString(first_at,'UTC'),toString(last_at,'UTC'),events FROM filtered WHERE {afterTime:Int64}=0 OR toUnixTimestamp64Milli(last_at)<{afterTime:Int64} OR (toUnixTimestamp64Milli(last_at)={afterTime:Int64} AND session_id>{afterKey:String}) ORDER BY last_at DESC,session_id LIMIT {limit:UInt32}"+Limits,project,days)){
   QueryParameters(command,q);using var rows=await command.ExecuteReaderAsync(ct);while(await rows.ReadAsync(ct))sessions.Add(new(rows.GetString(0),rows.GetString(1),rows.GetString(2),Convert.ToInt64(rows.GetValue(3))));
  }
  var hasMore=sessions.Count>q.Limit;var selected=sessions.Take(q.Limit).ToArray();var tail=selected.LastOrDefault();
  return new(days,selected,[],hasMore,hasMore&&tail is not null?Cursor(q.Snapshot,DateTimeOffset.Parse(tail.LastAt+"Z",System.Globalization.CultureInfo.InvariantCulture).ToUnixTimeMilliseconds(),tail.Id):null,total,q.Snapshot);
 }
 public async Task<FrictionReport> FrictionAsync(string project,int days,InteractionQuery q,CancellationToken ct)
 {
  using var connection=Connection();await connection.OpenAsync(ct);var result=new List<FrictionRow>();
  using var command=Command(connection,$$"""
   WITH scoped AS (
    SELECT *,JSONExtractString(if(isValidJSON(properties),properties,'{}'),'page_route') AS route,
     JSONExtractString(if(isValidJSON(properties),properties,'{}'),'device_class') AS coarse_device,
     replaceRegexpOne(path(ifNull(url,'')),'/+$','') AS public_path,
     protocol(ifNull(url,'')) IN ('http','https') AND domain(ifNull(url,''))!='' AS public_url_valid
    {{Window}} AND name IN ('$error','$rageclick')
   ), grouped AS (
    SELECT if(name='$error',if(route IN ('/','/shop','/stores','/clinics','/groomers','/coaches','/schools','/pansions','/store/basket','/store/basket/invoice','/payment','/consultations/buy','/store/products/:id')
      OR match(route,'^/(clinic|coach|groomer|school|pansion)/(center|clinic|coach|groomer|school|pansion|finalize-center-reserve|finalize-reserve)-:id$'),route,'(unknown)'),multiIf(
      NOT public_url_valid,'(unknown)',public_path='','/',
      public_path IN ('/shop','/stores','/clinics','/groomers','/coaches','/schools','/pansions','/store/basket','/store/basket/invoice','/payment','/consultations/buy'),public_path,
      match(public_path,'^/store/products/[0-9]{1,20}$'),'/store/products/:id',
      match(public_path,'^/(clinic|coach|groomer|school|pansion)/(center|clinic|coach|groomer|school|pansion|finalize-center-reserve|finalize-reserve)-[0-9]{1,20}$'),replaceRegexpOne(public_path,'-[0-9]+$','-:id'),
      '(unknown)')) AS page,
     if(name='$error',if(coarse_device IN ('mobile','tablet','desktop'),coarse_device,'unknown'),
      multiIf(match(lowerUTF8(ifNull(user_agent,'')),'ipad|tablet'),'tablet',match(lowerUTF8(ifNull(user_agent,'')),'mobi|android|iphone'),'mobile',ifNull(user_agent,'')='','unknown','desktop')) AS device,
     countIf(name='$error') AS errors,countIf(name='$rageclick') AS rage_clicks,uniqExactIf(session_id,session_id!='') AS sessions
    FROM scoped GROUP BY page,device
   ) SELECT page,device,errors,rage_clicks,sessions FROM grouped WHERE concat(page,'\n',device)>{afterKey:String}
   ORDER BY page,device LIMIT {limit:UInt32}
   """+Limits,project,days);QueryParameters(command,q);
  using var rows=await command.ExecuteReaderAsync(ct);while(await rows.ReadAsync(ct))result.Add(new(rows.GetString(0),rows.GetString(1),Convert.ToInt64(rows.GetValue(2)),Convert.ToInt64(rows.GetValue(3)),Convert.ToInt64(rows.GetValue(4))));
  var more=result.Count>q.Limit;var page=result.Take(q.Limit).ToArray();var last=page.LastOrDefault();return new(days,q.Snapshot,page,more&&last is not null?Cursor(q.Snapshot,0,last.Page+"\n"+last.Device):null);
 }
 public async Task<BehavioralSegment> SegmentAsync(string project,int days,long snapshot,CancellationToken ct)
 {
  using var connection=Connection();await connection.OpenAsync(ct);
  using var command=Command(connection,$$"""
   WITH visitors AS (
    SELECT anonymous_id,countIf(name='view_item') AS views,countIf(name='add_to_cart') AS adds
    {{Window}} AND anonymous_id!='' GROUP BY anonymous_id
   ), sessions AS (
    SELECT anonymous_id,session_id,countIf(name='view_item') AS views,countIf(name='add_to_cart') AS adds
    {{Window}} AND anonymous_id!='' AND session_id!='' GROUP BY anonymous_id,session_id
   ) SELECT (SELECT count() FROM visitors),(SELECT countIf(views>0 AND adds=0) FROM visitors),
    (SELECT count() FROM sessions),(SELECT countIf(views>0 AND adds=0) FROM sessions)
   """+Limits,project,days);Add(command,"snapshot",snapshot);
  using var rows=await command.ExecuteReaderAsync(ct);await rows.ReadAsync(ct);
  return new(days,snapshot,Convert.ToInt64(rows.GetValue(0)),Convert.ToInt64(rows.GetValue(1)),"anonymous visitor with view_item and no add_to_cart anywhere in the selected received-at window; reportable consent only; aggregate, not a delivery audience",Convert.ToInt64(rows.GetValue(2)),Convert.ToInt64(rows.GetValue(3)));
 }
}
