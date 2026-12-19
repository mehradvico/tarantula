using Tarantula.Application.Diagnostics;
using Tarantula.Application.Growth;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Tarantula.Application.Abstractions;
using Tarantula.Infrastructure.ClickHouse;
using Tarantula.Infrastructure.Pastil;
using Tarantula.Infrastructure.Projects;
using Tarantula.Infrastructure.Reporting;
using Tarantula.Application.Reporting;

namespace Tarantula.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(services);
        ArgumentNullException.ThrowIfNull(configuration);

        services.AddOptions<ClickHouseOptions>()
            .Bind(configuration.GetSection(ClickHouseOptions.SectionName))
            .ValidateDataAnnotations()
            .ValidateOnStart();

        services.AddOptions<ProjectsOptions>()
            .Bind(configuration.GetSection(ProjectsOptions.SectionName))
            .ValidateOnStart();

        // ClickHouse compresses its answers, so the handler must decompress them. Pooled connections are
        // recycled every few minutes so DNS changes are picked up.
        services.AddHttpClient(ClickHouseEventStore.HttpClientName, client => client.Timeout = TimeSpan.FromSeconds(30))
            .ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler
            {
                AutomaticDecompression = System.Net.DecompressionMethods.All,
                PooledConnectionLifetime = TimeSpan.FromMinutes(5)
            });
        services.Configure<SqlBiOptions>(configuration.GetSection("Tarantula:Bi"));
        services.AddSingleton<IReadOnlySqlReader, ReadOnlySqlReader>();
        services.AddSingleton<IBiReportReader, BiReportReader>();
        services.AddSingleton<IBiExportRenderer, BiExportRenderer>();
        services.AddSingleton<IDiagnosticsReader, ClickHouseDiagnosticsReader>();
        services.AddSingleton<IGrowthMeasureReader,ClickHouseGrowthReader>();
        services.AddSingleton<IEventStore, ClickHouseEventStore>();
        services.AddSingleton<IJourneyEventReader, ClickHouseJourneyEventReader>();
        services.AddSingleton<IActivityReportReader, ClickHouseActivityReportReader>();
        services.AddSingleton<IMarketingAnalyticsReader, Marketing.MarketingAnalyticsReader>();
        services.AddSingleton<ICampaignLinkReader, Marketing.CampaignLinkReader>();
        services.AddSingleton<IEventAnalyticsReader, ClickHouseEventAnalyticsReader>();
        services.AddSingleton<IInteractionReportsReader, ClickHouseInteractionReader>();
        services.AddSingleton<IAcquisitionReader, ClickHouseAcquisitionReader>();
        services.AddSingleton<IEcommerceReader, ClickHouseEcommerceReader>();
        services.AddSingleton<IProductActivityReader, ClickHouseProductActivityReader>();
        services.AddSingleton<IVendorTrafficReader, ClickHouseVendorTrafficReader>();
        services.AddSingleton<IVendorAttributionActivityReader, ClickHouseVendorAttributionActivityReader>();
        services.AddSingleton<IVendorAttributionFactsReader, PastilVendorAttributionFactsReader>();
        services.AddSingleton<IVendorEligibilityReader, PastilVendorAttributionFactsReader>();
        services.AddSingleton<IBehaviorReportsReader, ClickHouseBehaviorReportsReader>();
        services.AddSingleton<IPageFlowReader, ClickHousePageFlowReader>();
        services.AddSingleton<IVendorPerformanceReader, PastilVendorPerformanceReader>();
        services.AddSingleton<IGoalReader, ClickHouseGoalReader>();
        services.AddSingleton<ClickHouseLiveStatsReader>();
        services.AddSingleton<ILiveStatsReader>(sp => new CachedLiveStatsReader(
            sp.GetRequiredService<ClickHouseLiveStatsReader>(), sp.GetRequiredService<TimeProvider>()));
        services.AddHostedService<ClickHouseSchemaInitializer>();
        services.AddSingleton<IProjectRegistry, ConfigProjectRegistry>();

        // The product's own business data (Pastil), through read-only views. Optional: without a connection string
        // the use cases answer "business_not_connected".
        services.Configure<PastilOptions>(configuration.GetSection(PastilOptions.SectionName));
        services.AddSingleton<IBusinessHistoryReader, PastilBusinessHistoryReader>();
        services.AddScoped<IBusinessNameReader, PastilBusinessNameReader>();
        services.AddSingleton<PastilBusinessReader>();
        services.AddSingleton<IRegistrationOtherResponseReader>(sp => sp.GetRequiredService<PastilBusinessReader>());
        services.AddSingleton<IVerifiedCommerceReader, PastilVerifiedCommerceReader>();
        services.AddSingleton<IBusinessReader>(sp => new CachedBusinessReader(
            sp.GetRequiredService<PastilBusinessReader>(), sp.GetRequiredService<TimeProvider>()));
        return services;
    }
}
