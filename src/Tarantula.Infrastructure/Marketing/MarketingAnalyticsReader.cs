using System.Data.Common;
using System.Globalization;
using Tarantula.Domain.Events;
using ClickHouse.Client.ADO;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Tarantula.Application.Abstractions;
using Tarantula.Application.Analytics;
using Tarantula.Infrastructure.ClickHouse;
using Tarantula.Infrastructure.Pastil;
using Tarantula.Infrastructure.Projects;
namespace Tarantula.Infrastructure.Marketing;

public sealed class MarketingAnalyticsReader(IHttpClientFactory clients, IOptions<ClickHouseOptions> clickHouse,
    IOptions<PastilOptions> pastil, IOptions<ProjectsOptions> projects, ILogger<MarketingAnalyticsReader> logger)
    : IMarketingAnalyticsReader
{
    public const int MaxRows = 10000;
    public async Task<MarketingData> GetAsync(string projectId, DateTimeOffset fromUtc, DateTimeOffset toUtcExclusive, CancellationToken ct)
    {
        var secret = projects.Value.Items.FirstOrDefault(p => p.Id == projectId)?.ReadKey;
        if (string.IsNullOrWhiteSpace(secret)) return new([new("commerce", false, null, "identity_key_unavailable"),
            new("sessions", false, null, "identity_key_unavailable"), new("events", false, null, "identity_key_unavailable")], [], [], [], false);
        string? Key(string kind, string? value) => MarketingIdentity.Hash(secret, projectId, kind, value);
        var sources = new List<MarketingSource>();
        var conversions = new List<MarketingConversion>();
        var sessions = new List<MarketingSession>();
        var events = new List<MarketingEvent>();
        var truncated = false;
        // Run sequentially to keep the shared server's peak connection/memory usage bounded.
        if (projectId != "pastil" || string.IsNullOrWhiteSpace(pastil.Value.ConnectionString))
            sources.Add(new("commerce", false, null, projectId == "pastil" ? "not_connected" : "project_not_connected"));
        else try
        {
            await using var connection = new SqlConnection(pastil.Value.ConnectionString);
            await connection.OpenAsync(ct);
            await using var command = connection.CreateCommand();
            command.CommandTimeout = pastil.Value.CommandTimeoutSeconds;
            command.CommandText = """
                SELECT TOP (@limit) ConversionId, ConversionType, PaymentId, PaidAt, UserId, VendorKind,
                    VendorId, ServiceId, Status, CompletedAt, CancelledAt, Gross, Discount, Refund, NetRevenue,
                    VendorShare, FirstPaidAt, City, SessionId, AnonymousId, OrderId, BookingId, FirstObservedPaidAt
                FROM tarantula.MarketingConversions
                WHERE PaidAt >= @from AND PaidAt < @to ORDER BY PaidAt, ConversionId
                """;
            command.Parameters.AddWithValue("@limit", MaxRows + 1);
            command.Parameters.Add(new SqlParameter("@from", System.Data.SqlDbType.DateTime2) { Value = fromUtc.UtcDateTime });
            command.Parameters.Add(new SqlParameter("@to", System.Data.SqlDbType.DateTime2) { Value = toUtcExclusive.UtcDateTime });
            await using var rows = await command.ExecuteReaderAsync(ct);
            while (await rows.ReadAsync(ct))
            {
                if (conversions.Count == MaxRows) { truncated = true; break; }
                conversions.Add(new(Text(rows, 0)!, Text(rows, 1)!, Text(rows, 2)!, Utc(rows, 3)!.Value,
                    Key("user", Text(rows, 4)), Key("session", Text(rows, 18)), Key("anonymous", Text(rows, 19)), null, null, null, null, null, null, null, MarketingDimensions.VendorCity(Text(rows, 17)),
                    Text(rows, 5), Text(rows, 6), null, Text(rows, 7), Text(rows, 8)!, Utc(rows, 9), Utc(rows, 10),
                    Money(rows, 11), Money(rows, 12), Money(rows, 13), Money(rows, 14), null, null, null,
                    Money(rows, 15), null, MarketingHistoryRules.CertifiedFirstPaidAt(pastil.Value.MarketingHistoryCoverageVerified, Utc(rows, 16)),
                    Text(rows, 20), Text(rows, 21), Utc(rows, 22)));
            }
            sources.Add(new("commerce", true, conversions.Count == 0 ? null : conversions.Max(c => c.PaidAt), null));
        }
        catch (Exception ex) when (!ct.IsCancellationRequested)
        {
            conversions.Clear();
            var code = MarketingFinancialDiagnostics.ForException(ex);
            // Never log exception.Message/ToString(): SQL messages can contain connection and object details.
            logger.LogWarning("Marketing commerce unavailable ({FailureCode}; SQL number {SqlNumber}).", code,
                ex is SqlException sql ? sql.Number : (int?)null);
            sources.Add(new("commerce", false, null, code));
        }
        foreach (var source in new[] { "sessions", "events" })
        {
            try
            {
                using var connection = new ClickHouseConnection(clickHouse.Value.ConnectionString,
                    clients.CreateClient(ClickHouseEventStore.HttpClientName));
                await connection.OpenAsync(ct);
                using var command = connection.CreateCommand();
                command.CommandTimeout = 30;
                var table = ClickHouseSchema.EventsTable(clickHouse.Value);
                // Sessions are anchored at the first retained pageview, NOT the first event in the requested window.
                // Full-consent identity observations may occur on login or later events in the same session.
                // All consented facts participate in the identity graph; landing/start/UTM stay pageview/campaign scoped.
                // Shared sessions with multiple observed full-consent accounts remain unlinked.
                // Do not emit Vendor/product dimensions until an eligible-catalog join is available.
                command.CommandText = source == "sessions" ? $$"""
                    SELECT session_id, argMinIf(anonymous_id, tuple(received_at,id),name='$pageview'), minIf(received_at,name='$pageview'),
                        argMinIf(ifNull(url,''),tuple(received_at,id),name='$pageview'),
                        argMinIf(ifNull(referrer,''),tuple(received_at,id),name='$pageview'),
                        argMinIf(JSONExtractString(properties,'utm_source'),tuple(received_at,id),name='$campaign'),
                        argMinIf(JSONExtractString(properties,'utm_medium'),tuple(received_at,id),name='$campaign'),
                        argMinIf(JSONExtractString(properties,'utm_campaign'),tuple(received_at,id),name='$campaign'),
                        argMinIf(JSONExtractString(properties,'utm_content'),tuple(received_at,id),name='$campaign'),
                        argMinIf(JSONExtractString(properties,'utm_term'),tuple(received_at,id),name='$campaign'),
                        uniqExactIf(ifNull(user_id,''),consent=3 AND ifNull(user_id,'')!=''),
                        anyIf(ifNull(user_id,''),consent=3 AND ifNull(user_id,'')!=''),
                        argMinIf(if(consent IN (2,3),ifNull(user_agent,''),''),tuple(received_at,id),name='$pageview')
                    FROM (SELECT * FROM {{table}} WHERE project_id={pid:String} AND received_at < {end:DateTime64(3)}
                        AND consent IN (1,2,3) AND session_id!=''
                        ORDER BY received_at,id LIMIT 1 BY id)
                    GROUP BY session_id HAVING minIf(received_at,name='$pageview')>={start:DateTime64(3)} AND countIf(name='$pageview')>0
                    ORDER BY minIf(received_at,name='$pageview'),session_id LIMIT {{MaxRows + 1}}
                    SETTINGS max_execution_time=20, max_memory_usage=134217728, max_rows_to_read=2000000, read_overflow_mode='throw'
                    """ : $$"""
                    SELECT toString(id),session_id,occurred_at,name,
                        if(name='experiment_exposure' AND consent IN (2,3),JSONExtractString(if(isValidJSON(properties),properties,'{}'),'experiment'),'') AS experiment,
                        if(name='experiment_exposure' AND consent IN (2,3),JSONExtractString(if(isValidJSON(properties),properties,'{}'),'variant'),'') AS variant,
                        if(name='experiment_exposure' AND consent IN (2,3),JSONExtractInt(if(isValidJSON(properties),properties,'{}'),'revision'),0) AS revision,
                        if(name IN ('purchase','booking_paid') AND consent IN (2,3),JSONExtractString(if(isValidJSON(properties),properties,'{}'),'payment_id'),'') AS payment_id,
                        if(consent IN (2,3),ifNull(url,''),'') AS event_url,
                        if(consent IN (2,3),ifNull(user_agent,''),'') AS event_agent,
                        if(name='$error' AND consent IN (2,3),JSONExtractString(if(isValidJSON(properties),properties,'{}'),'page_route'),'') AS diagnostic_page,
                        if(name='$error' AND consent IN (2,3),JSONExtractString(if(isValidJSON(properties),properties,'{}'),'device_class'),'') AS diagnostic_device
                    FROM {{table}}
                    WHERE project_id={pid:String} AND received_at>={start:DateTime64(3)} AND received_at<{end:DateTime64(3)}
                        AND consent IN (1,2,3) AND session_id!=''
                        AND name IN ('$pageview','view_item','add_to_cart','begin_checkout','purchase','refund',
                            'product_view','checkout_started','view_vendor','vendor_view','view_service','service_view',
                            'booking_start','booking_started','begin_booking','booking_slot_selected','select_slot','select_booking_time',
                            'booking_payment_started','begin_booking_payment','booking_paid','service_completed','booking_cancelled','experiment_exposure',
                            'view_item_failed','add_to_cart_failed','view_service_failed','booking_start_failed','booking_slot_failed','booking_payment_failed','checkout_failed','booking_failed','payment_failed','checkout_outcome_unknown','$error')
                    ORDER BY received_at,id LIMIT 1 BY id LIMIT {{MaxRows + 1}}
                    SETTINGS max_execution_time=20, max_memory_usage=134217728, max_rows_to_read=2000000, read_overflow_mode='throw'
                    """;
                Add(command,"pid",projectId); Add(command,"start",fromUtc.UtcDateTime); Add(command,"end",toUtcExclusive.UtcDateTime);
                using var rows = await command.ExecuteReaderAsync(ct);
                while (await rows.ReadAsync(ct))
                {
                    if ((source == "sessions" ? sessions.Count : events.Count) == MaxRows) { truncated = true; break; }
                    if (source == "events")
                    {
                        var exposure=MarketingDimensions.ExperimentExposure(Text(rows,3),Text(rows,4),Text(rows,5),
                            Convert.ToInt64(rows.GetValue(6),CultureInfo.InvariantCulture));
                        events.Add(new(Key("event",Text(rows,0))!, Key("session",Text(rows,1))!,
                            Utc(rows,2)!.Value, Text(rows,3)!, null,null,null,exposure.Experiment,exposure.Variant,exposure.Revision,MarketingPaymentEventIds.TryParse(Text(rows,7)),MarketingDimensions.Page(Text(rows,8)) ?? (DiagnosticSanitizer.PageRoute(Text(rows,10)) is var route && route!="unknown" ? route : null),
                            string.IsNullOrEmpty(Text(rows,9)) ? DiagnosticSanitizer.DeviceClass(Text(rows,11)) : MarketingDimensions.Device(Text(rows,9))));
                    }
                    else
                    {
                        var url = Text(rows,3); var referrer = Text(rows,4);
                        string? Utm(int i,string name) => Token(Text(rows,i)) ?? Token(Parameter(url,name));
                        var utmSource = Utm(5,"utm_source"); var medium = Utm(6,"utm_medium");
                        var host = Host(referrer); var ownHost = Host(url);
                        var knownLanding = !string.IsNullOrEmpty(ownHost);
                        var external = host is not null && ownHost is not null && host != ownHost;
                        // An invalid/redacted referrer is Unknown, never Direct.
                        var hasCampaign = Enumerable.Range(5,5).Any(i => !string.IsNullOrEmpty(Text(rows,i)))
                            || new[] { "utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term" }.Any(name => !string.IsNullOrEmpty(Parameter(url,name)));
                        var direct = knownLanding && string.IsNullOrEmpty(referrer) && !hasCampaign;
                        sessions.Add(new(Key("session",Text(rows,0))!, Key("anonymous",Text(rows,1)), Utc(rows,2)!.Value,
                            utmSource ?? (external ? host : direct ? "(direct)" : null),
                            medium ?? (external ? "referral" : direct ? "(none)" : null), Utm(7,"utm_campaign"),
                            Utm(8,"utm_content"),Utm(9,"utm_term"),Landing(url),MarketingDimensions.Device(Text(rows,12)),null,
                            MarketingIdentity.SessionUserKey(secret,projectId,Convert.ToUInt64(rows.GetValue(10),CultureInfo.InvariantCulture),Text(rows,11))));
                    }
                }
                sources.Add(new(source,true,source == "sessions" ? (sessions.Count == 0 ? null : sessions.Max(s=>s.StartedAt))
                    : (events.Count == 0 ? null : events.Max(e=>e.OccurredAt)),null));
            }
            catch (Exception ex) when (!ct.IsCancellationRequested)
            {
                if (source == "sessions") sessions.Clear(); else events.Clear();
                logger.LogWarning("Marketing {Source} read failed ({ExceptionType}).",source,ex.GetType().Name);
                sources.Add(new(source,false,null,"read_unavailable"));
            }
        }
        return new(sources,conversions,sessions,events,truncated);
    }
    private static void Add(DbCommand command,string name,object value) { var p=command.CreateParameter();p.ParameterName=name;p.Value=value;command.Parameters.Add(p); }
    private static string? Text(DbDataReader row,int index) => row.IsDBNull(index) ? null : Convert.ToString(row.GetValue(index),CultureInfo.InvariantCulture);
    private static decimal? Money(DbDataReader row,int index) => row.IsDBNull(index) ? null : Convert.ToDecimal(row.GetValue(index),CultureInfo.InvariantCulture);
    private static DateTimeOffset? Utc(DbDataReader row,int index) => row.IsDBNull(index) ? null : new DateTimeOffset(DateTime.SpecifyKind(Convert.ToDateTime(row.GetValue(index),CultureInfo.InvariantCulture),DateTimeKind.Utc));
    private static string? Token(string? value) => MarketingDimensions.CampaignTag(value);
    private static string? Host(string? value) => Uri.TryCreate(value,UriKind.Absolute,out var uri) && uri.Scheme is "http" or "https" ? Token(uri.Host.ToLowerInvariant()) : null;
    private static string? Parameter(string? value,string name)
    {
        if (!Uri.TryCreate(value,UriKind.Absolute,out var uri)) return null;
        foreach (var part in uri.Query.TrimStart('?').Split('&'))
        {
            var pair=part.Split('=',2);
            if (pair.Length==2 && pair[0]==name) { try { return Uri.UnescapeDataString(pair[1].Replace('+',' ')); } catch (UriFormatException) { return null; } }
        }
        return null;
    }
    // Only known static pages are exposed. Dynamic paths can contain personal identifiers.
    private static string? Landing(string? value) => Uri.TryCreate(value,UriKind.Absolute,out var uri) &&
        uri.AbsolutePath is "/" or "/shop" or "/stores" or "/clinics" or "/groomers" or "/coaches" or "/schools" or "/pansions" ? uri.AbsolutePath : null;
}
