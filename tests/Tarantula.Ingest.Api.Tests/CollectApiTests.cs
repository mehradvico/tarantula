using System.Net;
using System.Net.Http.Json;
using System.Runtime.CompilerServices;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Tarantula.Application.Abstractions;
using Tarantula.Domain.Events;

namespace Tarantula.Ingest.Api.Tests;

public sealed class CollectApiTests : IClassFixture<CollectApiTests.Factory>
{
    private const string Key = "tk_dev_local_only";

    public sealed class Factory : WebApplicationFactory<Program>
    {
        public FakeStore Store { get; } = new();

        protected override void ConfigureWebHost(Microsoft.AspNetCore.Hosting.IWebHostBuilder builder) =>
            builder.ConfigureServices(services =>
            {
                // No real ClickHouse in tests: drop the schema initializer and use an in-memory store.
                foreach (var d in services.Where(d => d.ServiceType == typeof(IHostedService)
                                                      && d.ImplementationType?.Name == "ClickHouseSchemaInitializer").ToList())
                {
                    services.Remove(d);
                }

                services.AddSingleton<IEventStore>(Store);
                services.AddSingleton<ILiveStatsReader>(Live);
                services.AddSingleton<IJourneyEventReader>(Journey);
                services.AddSingleton<IActivityReportReader>(Activity);
            });

        public FakeLive Live { get; } = new();
        public FakeJourney Journey { get; } = new();
        public FakeActivity Activity { get; } = new();
    }

    public sealed class FakeActivity : IActivityReportReader
    {
        public string? Page { get; private set; }
        public string? Goal { get; private set; }
        public string? Profile { get; private set; }
        public bool FailRead { get; set; }

        public Task<ActivityReport> ReadActivityAsync(string projectId, DateOnly firstDay, DateOnly today, DateTimeOffset until,
            string? page, string? goal, CancellationToken cancellationToken)
        {
            Assert.Equal("demo", projectId);
            if (FailRead) throw new TimeoutException("Test query timed out.");
            Page = page;
            Goal = goal;
            var counts = new ActivityTotals(2, 4, 6, 9, 3, 1);
            return Task.FromResult(new ActivityReport(firstDay, today, counts, [new ActivityBucket(today, counts)], [], []));
        }

        public Task<IReadOnlyList<CohortCount>> ReadRetentionAsync(string projectId, DateOnly firstDay, DateTimeOffset until,
            CancellationToken cancellationToken)
        {
            Assert.Equal("demo", projectId);
            return Task.FromResult<IReadOnlyList<CohortCount>>(
                [new(firstDay, 0, 4), new(firstDay, 1, 2), new(firstDay.AddDays(7), 0, 5)]);
        }

        public Task<VendorTrafficReport> ReadVendorTrafficAsync(string projectId, DateOnly firstDay, DateOnly today,
            DateTimeOffset until, string vendor, string profile, CancellationToken cancellationToken)
        {
            Assert.Equal("demo", projectId);
            Profile = profile;
            return Task.FromResult(new VendorTrafficReport(firstDay, today, 9, 5, 7, 4, [new("link-id", 7, 4)]));
        }
    }

    public sealed class FakeJourney : IJourneyEventReader
    {
        public IReadOnlyList<JourneyEvent> Events { get; set; } = [];

        public async IAsyncEnumerable<JourneyEvent> ReadAsync(
            string projectId, DateTimeOffset from, DateTimeOffset until, int limit,
            [EnumeratorCancellation] CancellationToken cancellationToken, bool includeGeometry = false, ExperimentEventFilter? experiment = null)
        {
            Assert.Equal("demo", projectId);
            await Task.CompletedTask;
            foreach (var row in Events.Where(row => row.OccurredAt >= from && row.OccurredAt < until)
                         .Where(row => experiment is null || row.ExperimentVariant is not null || row.Name == experiment.Goal)
                         .OrderBy(row => row.SessionId).ThenBy(row => row.AnonymousId)
                         .ThenBy(row => row.OccurredAt).Take(limit))
            {
                cancellationToken.ThrowIfCancellationRequested();
                yield return row;
            }
        }
    }

    public sealed class FakeLive : ILiveStatsReader
    {
        public LiveCounts Counts { get; set; } = new(0, 0, []);

        public Task<LiveCounts> GetAsync(string projectId, int windowSeconds, CancellationToken cancellationToken) =>
            Task.FromResult(Counts);
    }

    public sealed class FakeStore : IEventStore
    {
        private readonly object _gate = new();
        private readonly List<TrackedEvent> _events = [];

        public IReadOnlyList<TrackedEvent> Events
        {
            get
            {
                lock (_gate)
                {
                    return _events.ToList();
                }
            }
        }

        public Task AppendAsync(IReadOnlyList<TrackedEvent> events, CancellationToken cancellationToken)
        {
            lock (_gate)
            {
                _events.AddRange(events);
            }

            return Task.CompletedTask;
        }
    }

    private readonly Factory _factory;
    private readonly HttpClient _client;

    public CollectApiTests(Factory factory)
    {
        _factory = factory;
        _client = factory.CreateClient();
    }

    private static HttpRequestMessage Post(string body, string? key = Key, string url = "/v1/collect", string contentType = "application/json")
    {
        var request = new HttpRequestMessage(HttpMethod.Post, url)
        {
            Content = new StringContent(body, Encoding.UTF8, contentType)
        };
        if (key is not null)
        {
            request.Headers.Add("X-Tarantula-Key", key);
        }

        return request;
    }

    private const string OneEvent = """
        {"events":[{"name":"$pageview","anonymousId":"a1","sessionId":"s1","consent":"full",
                    "url":"https://shop.example/","properties":{"plan":"gold"}}]}
        """;

    [Fact]
    public async Task HealthReturnsOk()
    {
        var response = await _client.GetAsync(new Uri("/health", UriKind.Relative));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task ValidBatchReturns202AndIsStored()
    {
        var before = _factory.Store.Events.Count;

        var response = await _client.SendAsync(Post(OneEvent));

        Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(1, body.GetProperty("accepted").GetInt32());
        var stored = _factory.Store.Events.Skip(before).Single();
        Assert.Equal("demo", stored.ProjectId);
        Assert.Equal("""{"plan":"gold"}""", stored.PropertiesJson);
    }

    [Fact]
    public async Task MissingKeyReturns401()
    {
        var response = await _client.SendAsync(Post(OneEvent, key: null));

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task UnknownKeyReturns401()
    {
        var response = await _client.SendAsync(Post(OneEvent, key: "nope"));

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task KeyInQueryWithTextPlainBodyWorksForSendBeacon()
    {
        var response = await _client.SendAsync(Post(OneEvent, key: null, url: $"/v1/collect?k={Key}", contentType: "text/plain"));

        Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);
    }

    [Fact]
    public async Task InvalidJsonReturns400()
    {
        var response = await _client.SendAsync(Post("{not json"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task MissingEventsArrayReturns400()
    {
        var response = await _client.SendAsync(Post("{}"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task MissingConsentDropsTheEvent()
    {
        var before = _factory.Store.Events.Count;
        const string noConsent = """{"events":[{"name":"$click","anonymousId":"a1","sessionId":"s1"}]}""";

        var response = await _client.SendAsync(Post(noConsent));

        Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(0, body.GetProperty("accepted").GetInt32());
        Assert.Equal(1, body.GetProperty("dropped").GetInt32());
        Assert.Equal(before, _factory.Store.Events.Count);
    }

    [Fact]
    public async Task InvalidEventIsReportedButTheBatchSucceeds()
    {
        const string mixed = """
            {"events":[{"name":"bad name","anonymousId":"a1","sessionId":"s1","consent":"full"},
                       {"name":"ok","anonymousId":"a1","sessionId":"s1","consent":"full"}]}
            """;

        var response = await _client.SendAsync(Post(mixed));

        Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(1, body.GetProperty("accepted").GetInt32());
        Assert.Equal("invalid_name", body.GetProperty("rejected")[0].GetProperty("reason").GetString());
    }

    [Fact]
    public async Task PreflightAllowsAnyOrigin()
    {
        var request = new HttpRequestMessage(HttpMethod.Options, "/v1/collect");
        request.Headers.Add("Origin", "https://shop.example");
        request.Headers.Add("Access-Control-Request-Method", "POST");
        request.Headers.Add("Access-Control-Request-Headers", "content-type,x-tarantula-key");

        var response = await _client.SendAsync(request);

        Assert.True(response.IsSuccessStatusCode);
        Assert.True(response.Headers.Contains("Access-Control-Allow-Origin"));
    }
}
