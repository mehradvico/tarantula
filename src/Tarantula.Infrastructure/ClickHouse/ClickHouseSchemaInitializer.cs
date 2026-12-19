using ClickHouse.Client.ADO;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Tarantula.Infrastructure.ClickHouse;

/// <summary>Creates the event schema. Development serves independent SQL reports while ClickHouse starts.</summary>
internal sealed class ClickHouseSchemaInitializer(
    IHttpClientFactory httpClientFactory,
    IOptions<ClickHouseOptions> options,
    IHostEnvironment environment,
    ILogger<ClickHouseSchemaInitializer> logger) : BackgroundService
{
    private const int Attempts = 10;
    private static readonly TimeSpan Delay = TimeSpan.FromSeconds(3);

    private readonly ClickHouseOptions _options = options.Value;

    public override Task StartAsync(CancellationToken cancellationToken) => environment.IsDevelopment()
        ? base.StartAsync(cancellationToken)
        : InitializeAsync(Attempts, cancellationToken);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await Task.Yield();
        await InitializeAsync(null, stoppingToken);
    }

    private async Task InitializeAsync(int? maxAttempts, CancellationToken cancellationToken)
    {
        for (var attempt = 1; ; attempt++)
        {
            try
            {
                await ApplyAsync(cancellationToken);
                logger.LogInformation("ClickHouse schema is ready (database {Database}).", _options.Database);
                return;
            }
            catch (Exception ex) when ((!maxAttempts.HasValue || attempt < maxAttempts) && !cancellationToken.IsCancellationRequested)
            {
                if (maxAttempts.HasValue || attempt == 1 || attempt % 10 == 0)
                {
                    logger.LogWarning(ex, "ClickHouse is not ready (attempt {Attempt}); retrying.", attempt);
                }
                await Task.Delay(maxAttempts.HasValue ? Delay : TimeSpan.FromSeconds(15), cancellationToken);
            }
        }
    }

    private async Task ApplyAsync(CancellationToken cancellationToken)
    {
        using var connection = new ClickHouseConnection(
            _options.ConnectionString, httpClientFactory.CreateClient(ClickHouseEventStore.HttpClientName));
        await connection.OpenAsync(cancellationToken);

        if (!_options.InitializeSchema)
        {
            using var check = connection.CreateCommand();
            check.CommandText = $"SELECT {string.Join(", ", ClickHouseSchema.EventColumns)} FROM {ClickHouseSchema.EventsTable(_options)} LIMIT 0";
            await check.ExecuteNonQueryAsync(cancellationToken);
            return;
        }

        foreach (var statement in ClickHouseSchema.Statements(_options))
        {
            using var command = connection.CreateCommand();
            command.CommandText = statement;
            await command.ExecuteNonQueryAsync(cancellationToken);
        }
    }
}
