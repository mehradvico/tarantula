using Tarantula.Application.Diagnostics;
using Tarantula.Application.Growth;
using Microsoft.Extensions.DependencyInjection;
using Tarantula.Application.Abstractions;
using Tarantula.Application.Analytics;
using Tarantula.Application.Business;
using Tarantula.Application.Ingest;
using Tarantula.Application.Journeys;
using JourneyVendorTrafficQuery = Tarantula.Application.Journeys.GetVendorTrafficQuery;
using JourneyVendorTrafficHandler = Tarantula.Application.Journeys.GetVendorTrafficHandler;
using JourneyVendorTrafficReport = Tarantula.Application.Abstractions.VendorTrafficReport;
using Tarantula.Application.Reporting;
using Tarantula.Application.Live;

namespace Tarantula.Application;

public static class DependencyInjection
{
    /// <summary>Registers every use case by hand, so this list is the index of what the system can do.</summary>
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        ArgumentNullException.ThrowIfNull(services);

        services.AddSingleton(TimeProvider.System);
        services.AddScoped<IQueryHandler<GetMarketingAnalyticsQuery, MarketingReport>, GetMarketingAnalyticsHandler>();
        services.AddScoped<IQueryHandler<GetBusinessHistoryQuery, BusinessHistoryReport>, GetBusinessHistoryHandler>();
        services.AddScoped<SqlExplorerHandler>();
        services.AddScoped<IQueryHandler<GetGrowthMeasureQuery,GrowthMeasureReport>,GetGrowthMeasureHandler>();
        services.AddScoped<IQueryHandler<GetDiagnosticsQuery, DiagnosticsReport>, GetDiagnosticsHandler>();
        services.AddScoped<IQueryHandler<GetBiCatalogQuery, BiCatalog>, GetBiCatalogHandler>();
        services.AddScoped<IQueryHandler<GetBiReportQuery, BiReport>, GetBiReportHandler>();
        services.AddScoped<IQueryHandler<GetBiExportQuery, BiExportFile>, GetBiExportHandler>();
        services.AddScoped<IQueryHandler<GetBiModelsQuery, BiSemanticCatalog>, GetBiModelsHandler>();
        services.AddScoped<IQueryHandler<GetBiMetricsQuery, BiMetricReport>, GetBiMetricsHandler>();
        services.AddScoped<ICommandHandler<IngestEventsCommand, IngestEventsResult>, IngestEventsHandler>();
        services.AddScoped<IQueryHandler<GetLiveSnapshotQuery, LiveSnapshot>, GetLiveSnapshotHandler>();
        services.AddScoped<IQueryHandler<GetJourneyQuery, JourneyReport>, GetJourneyHandler>();
        services.AddScoped<IQueryHandler<GetSessionReplayQuery, SessionReplayReport>, GetSessionReplayHandler>();
        services.AddScoped<IQueryHandler<GetHeatmapQuery, HeatmapReport>, GetHeatmapHandler>();
        services.AddScoped<IQueryHandler<GetFunnelQuery, FunnelReport>, GetFunnelHandler>();
        services.AddScoped<IQueryHandler<GetProductAnalyticsQuery, ProductAnalytics>, GetProductAnalyticsHandler>();
        services.AddScoped<IQueryHandler<GetExperimentResultsQuery, ExperimentResults>, GetExperimentResultsHandler>();
        services.AddScoped<IQueryHandler<GetActivityQuery, ActivityReport>, GetActivityHandler>();
        services.AddScoped<IQueryHandler<GetRetentionQuery, RetentionReport>, GetRetentionHandler>();
        services.AddScoped<IQueryHandler<JourneyVendorTrafficQuery, JourneyVendorTrafficReport>, JourneyVendorTrafficHandler>();
        services.AddScoped<IQueryHandler<GetEventAnalyticsQuery, EventAnalyticsReport>, GetEventAnalyticsHandler>();
        services.AddScoped<IQueryHandler<GetAcquisitionReportQuery, AcquisitionReport>, GetAcquisitionReportHandler>();
        services.AddScoped<IQueryHandler<GetEcommerceReportQuery, EcommerceReport>, GetEcommerceReportHandler>();
        services.AddScoped<IQueryHandler<GetVendorPerformanceQuery, VendorPerformanceReport>, GetVendorPerformanceHandler>();
        services.AddScoped<IQueryHandler<Analytics.GetVendorTrafficQuery, Analytics.VendorTrafficReport>, Analytics.GetVendorTrafficHandler>();
        services.AddScoped<IQueryHandler<GetVendorAttributionQuery, VendorAttributionReport>, GetVendorAttributionHandler>();
        services.AddScoped<IQueryHandler<GetBehaviorReportQuery, BehaviorReport>, GetBehaviorReportHandler>();
        services.AddScoped<IQueryHandler<GetGoalReportQuery, GoalReport>, GetGoalReportHandler>();
        services.AddScoped<IQueryHandler<GetBusinessOverviewQuery, BusinessOverview>, GetBusinessOverviewHandler>();
        services.AddScoped<IQueryHandler<GetSalesReportQuery, SalesReport>, GetSalesReportHandler>();
        services.AddScoped<IQueryHandler<GetBusinessConnectionQuery, BusinessConnectionStatus>, GetBusinessConnectionHandler>();
        services.AddScoped<IQueryHandler<RunBusinessSqlQuery, BusinessSqlResult>, RunBusinessSqlHandler>();
        services.AddScoped<IQueryHandler<GetUsersReportQuery, UsersReport>, GetUsersReportHandler>();
        services.AddScoped<IQueryHandler<GetVendorsReportQuery, VendorsReport>, GetVendorsReportHandler>();
        return services;
    }
}
