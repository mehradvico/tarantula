using Microsoft.Extensions.DependencyInjection;
using Tarantula.Application.Abstractions;
using Tarantula.Application.Business;
using Tarantula.Application.Ingest;
using Tarantula.Application.Journeys;
using Tarantula.Application.Live;

namespace Tarantula.Application;

public static class DependencyInjection
{
    /// <summary>Registers every use case by hand, so this list is the index of what the system can do.</summary>
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        ArgumentNullException.ThrowIfNull(services);

        services.AddSingleton(TimeProvider.System);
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
        services.AddScoped<IQueryHandler<GetVendorTrafficQuery, VendorTrafficReport>, GetVendorTrafficHandler>();
        services.AddScoped<IQueryHandler<GetBusinessOverviewQuery, BusinessOverview>, GetBusinessOverviewHandler>();
        services.AddScoped<IQueryHandler<GetSalesReportQuery, SalesReport>, GetSalesReportHandler>();
        services.AddScoped<IQueryHandler<GetBusinessConnectionQuery, BusinessConnectionStatus>, GetBusinessConnectionHandler>();
        services.AddScoped<IQueryHandler<RunBusinessSqlQuery, BusinessSqlResult>, RunBusinessSqlHandler>();
        services.AddScoped<IQueryHandler<GetUsersReportQuery, UsersReport>, GetUsersReportHandler>();
        services.AddScoped<IQueryHandler<GetVendorsReportQuery, VendorsReport>, GetVendorsReportHandler>();
        return services;
    }
}
