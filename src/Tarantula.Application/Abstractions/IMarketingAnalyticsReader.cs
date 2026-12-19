using Tarantula.Application.Analytics;
namespace Tarantula.Application.Abstractions;
public interface IMarketingAnalyticsReader
{
    Task<MarketingData> GetAsync(string projectId, DateTimeOffset fromUtc, DateTimeOffset toUtcExclusive, CancellationToken cancellationToken);
}
