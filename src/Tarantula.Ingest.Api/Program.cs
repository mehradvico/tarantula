using System.Threading.RateLimiting;
using Tarantula.Application;
using Tarantula.Infrastructure;
using Tarantula.Ingest.Api;
using Tarantula.Ingest.Api.Endpoints;
using Tarantula.Ingest.Api.Platform;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddApplication();
builder.Services.AddInfrastructure(builder.Configuration);
var appIdentity = builder.Services.AddAppIdentity(builder.Configuration);

// The collect endpoint is public by nature (it is called from visitors' browsers), so any origin may call it.
// Which origins may write to which project is enforced by the use case, using the project's allow list.
builder.Services.AddCors(options => options.AddPolicy(Program.CollectCorsPolicy, policy => policy
    .AllowAnyOrigin()
    .AllowAnyHeader()
    .WithMethods("POST", "OPTIONS")
    .SetPreflightMaxAge(TimeSpan.FromHours(1))));

// Reading is protected by a secret key, so any origin may call it from a dashboard during development.
builder.Services.AddCors(options => options.AddPolicy(Program.ReadCorsPolicy, policy => policy
    .AllowAnyOrigin()
    .AllowAnyHeader()
    .WithExposedHeaders("Content-Disposition", "X-Tarantula-Truncated", "X-Tarantula-Generated-At")
    .WithMethods("GET", "POST", "OPTIONS")));

var requestsPerMinute = builder.Configuration.GetValue("Tarantula:Ingest:RequestsPerMinute", 600);
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy(AppIdentityServices.RatePolicy, http => RateLimitPartition.GetFixedWindowLimiter(
        http.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 12, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
    // Bound simultaneous expensive BI queries across all projects on this small shared server.
    options.AddPolicy(Program.BiRateLimitPolicy, _ => RateLimitPartition.GetConcurrencyLimiter(
        "bi-report-queries", _ => new ConcurrencyLimiterOptions { PermitLimit = 2, QueueLimit = 0 }));
    options.AddPolicy(Program.CollectRateLimitPolicy, http => RateLimitPartition.GetFixedWindowLimiter(
        http.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = requestsPerMinute,
            Window = TimeSpan.FromMinutes(1),
            QueueLimit = 0
        }));

    // A stream is one request that lasts, so this only limits how fast clients may (re)connect.
    options.AddPolicy(Program.ReadRateLimitPolicy, http => RateLimitPartition.GetFixedWindowLimiter(
        http.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = 120,
            Window = TimeSpan.FromMinutes(1),
            QueueLimit = 0
        }));
});

builder.WebHost.ConfigureKestrel(kestrel => kestrel.Limits.MaxRequestBodySize = 512 * 1024);

var app = builder.Build();

if (!app.Environment.IsDevelopment())
{
    ProductionGuard.EnsureNoDevelopmentSecrets(app.Services);
}

app.UseCors();
app.UseRateLimiter();
app.UseAppIdentityGateway(appIdentity);
if (appIdentity.ConfigurationError(builder.Configuration) is null)
{
    app.UseAuthentication();
    app.UseAuthorization();
}
app.MapAppIdentity(appIdentity, builder.Configuration);
app.MapCollect();
app.MapLive();
app.MapJourney();
app.MapEventAnalytics();
app.MapMarketingAnalytics();
app.MapCampaignLinks();
app.MapBusinessHistory();
app.MapBusinessNames();
app.MapPageFlow();
app.MapInteractionReports();
app.MapBiReports();
app.MapBiExports();
app.MapBiSemanticModels();
app.MapSqlExplorer();
app.MapDiagnostics();
app.MapGrowthMeasures();
app.MapBusiness();
app.MapProject();

app.Run();

/// <summary>Marker type so integration tests can start the app with WebApplicationFactory.</summary>
public partial class Program
{
    internal const string CollectCorsPolicy = "collect";
    internal const string CollectRateLimitPolicy = "collect";
    internal const string BiRateLimitPolicy = "bi";
    internal const string ReadCorsPolicy = "read";
    internal const string ReadRateLimitPolicy = "read";
}
