using Tarantula.Application.Business;
using Tarantula.Application.Common;

namespace Tarantula.Application.Abstractions;

public interface IBusinessHistoryReader
{
    Task<Result<BusinessHistoryData>> GetAsync(string projectId, BusinessHistoryFilter filter, CancellationToken cancellationToken);
}
