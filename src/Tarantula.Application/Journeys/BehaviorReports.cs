using Tarantula.Application.Abstractions;
using Tarantula.Application.Common;

namespace Tarantula.Application.Journeys;

public sealed record GetSessionReplayQuery(string ReadKey, int Hours);
public sealed record ReplayStep(DateTimeOffset At, string Name, string? Page);
public sealed record ReplaySession(DateTimeOffset Start, DateTimeOffset End, int EventCount, IReadOnlyList<ReplayStep> Steps);
public sealed record SessionReplayReport(int TotalSessions, IReadOnlyList<ReplaySession> Sessions);

public sealed record GetHeatmapQuery(string ReadKey, int Hours, string? Page, string Device);
public sealed record HeatmapPage(string Page, int Events);
public sealed record HeatmapCell(int Column, int Row, int Clicks);
public sealed record ScrollMilestone(int Depth, int Sessions);
public sealed record HeatmapReport(IReadOnlyList<HeatmapPage> Pages, string? Page, int GridSize, int Clicks, int PlottedClicks,
    IReadOnlyList<HeatmapCell> Cells, IReadOnlyList<ScrollMilestone> Scroll);

internal static class BehaviorReportLimits
{
    public const int Limit = GetJourneyHandler.EventLimit;
    public static bool ValidHours(int hours) => hours is >= 1 and <= 168;
    public static Result<T> Unauthorized<T>() => Result<T>.Failure(ErrorKind.Unauthorized, "unknown_read_key", "Unknown read key.");
    public static Result<T> TooLarge<T>() => Result<T>.Failure(ErrorKind.TooLarge, "journey_event_limit", "Choose a shorter period.");
}

public sealed class GetSessionReplayHandler(IProjectRegistry projects, IJourneyEventReader events, TimeProvider clock)
    : IQueryHandler<GetSessionReplayQuery, SessionReplayReport>
{
    private const int SessionLimit = 25;
    private const int StepLimit = 80;

    public async Task<Result<SessionReplayReport>> HandleAsync(GetSessionReplayQuery query, CancellationToken cancellationToken)
    {
        var project = await projects.FindByReadKeyAsync(query.ReadKey, cancellationToken);
        if (project is null) return BehaviorReportLimits.Unauthorized<SessionReplayReport>();
        if (!BehaviorReportLimits.ValidHours(query.Hours))
            return Result<SessionReplayReport>.Failure(ErrorKind.Validation, "invalid_hours", "Hours must be between 1 and 168.");

        var until = clock.GetUtcNow();
        var recent = new PriorityQueue<ReplaySession, DateTimeOffset>();
        var total = 0;
        var rowCount = 0;
        (string SessionId, string AnonymousId)? session = null;
        var visibleCount = 0;
        var end = DateTimeOffset.MinValue;
        var steps = new List<ReplayStep>();

        await foreach (var row in events.ReadAsync(project.Id, until.AddHours(-query.Hours), until, BehaviorReportLimits.Limit + 1, cancellationToken))
        {
            if (++rowCount > BehaviorReportLimits.Limit) return BehaviorReportLimits.TooLarge<SessionReplayReport>();
            var key = (row.SessionId, row.AnonymousId);
            if (session != key)
            {
                FinishSession();
                session = key;
            }

            var name = CommerceEvents.CanonicalName(row.Name);
            if (!Visible(name)) continue;
            visibleCount++;
            end = row.OccurredAt;
            if (steps.Count < StepLimit) steps.Add(new ReplayStep(end, name, JourneyAnalysis.PagePath(row.Url)));
        }

        FinishSession();
        return Result<SessionReplayReport>.Success(new SessionReplayReport(total,
            recent.UnorderedItems.Select(item => item.Element).OrderByDescending(item => item.End).ToArray()));

        void FinishSession()
        {
            if (visibleCount == 0) return;
            total++;
            var item = new ReplaySession(steps[0].At, end, visibleCount, steps.ToArray());
            if (recent.Count < SessionLimit) recent.Enqueue(item, end);
            else recent.EnqueueDequeue(item, end);
            visibleCount = 0;
            steps.Clear();
        }
    }

    private static bool Visible(string name) => name is "$pageview" or "$click" or "$rageclick" or "$scroll"
        or "$error" or "$javascript_error" or "$unhandled_rejection" or "api_error" or "checkout_failed" or "payment_failed"
        or "booking_failed" or "booking_payment_failed" or "booking_slot_failed" or "booking_start_failed"
        or "checkout_outcome_unknown" or "view_item_failed" or "view_service_failed" or "add_to_cart_failed"
        || CommerceEvents.PurchaseStages.Contains(name, StringComparer.Ordinal) || CommerceEvents.BookingStages.Contains(name, StringComparer.Ordinal);
}

public sealed class GetHeatmapHandler(IProjectRegistry projects, IJourneyEventReader events, TimeProvider clock)
    : IQueryHandler<GetHeatmapQuery, HeatmapReport>
{
    private const int GridSize = 10;
    private static readonly int[] Depths = [25, 50, 75, 100];

    public async Task<Result<HeatmapReport>> HandleAsync(GetHeatmapQuery query, CancellationToken cancellationToken)
    {
        var project = await projects.FindByReadKeyAsync(query.ReadKey, cancellationToken);
        if (project is null) return BehaviorReportLimits.Unauthorized<HeatmapReport>();
        if (!BehaviorReportLimits.ValidHours(query.Hours) || query.Device is not ("all" or "narrow" or "wide")
            || query.Page is { } path && !JourneyAnalysis.ValidPageFilter(path))
            return Result<HeatmapReport>.Failure(ErrorKind.Validation, "invalid_heatmap_filter", "Choose a valid period, device and page path.");

        var until = clock.GetUtcNow();
        var pages = new Dictionary<string, int>(StringComparer.Ordinal);
        var cells = new int[GridSize, GridSize];
        var scroll = new int[Depths.Length];
        (string SessionId, string AnonymousId)? session = null;
        var sessionDepth = 0;
        var clicks = 0;
        var plotted = 0;
        var rowCount = 0;

        await foreach (var row in events.ReadAsync(project.Id, until.AddHours(-query.Hours), until, BehaviorReportLimits.Limit + 1,
            cancellationToken, includeGeometry: query.Page is not null))
        {
            if (++rowCount > BehaviorReportLimits.Limit) return BehaviorReportLimits.TooLarge<HeatmapReport>();
            if (row.Name is not ("$click" or "$scroll") || JourneyAnalysis.PagePath(row.Url) is not { } page) continue;

            if (query.Page is null)
            {
                pages[page] = pages.GetValueOrDefault(page) + 1;
                continue;
            }

            if (query.Page != page || !MatchesDevice(query.Device, row.Geometry)) continue;
            var key = (row.SessionId, row.AnonymousId);
            if (session != key)
            {
                FinishScroll();
                session = key;
            }

            if (row.Name == "$scroll")
            {
                if (row.Geometry?.Depth is 25 or 50 or 75 or 100) sessionDepth = Math.Max(sessionDepth, (int)row.Geometry.Depth.Value);
                continue;
            }

            clicks++;
            if (row.Geometry is { X: { } x, Y: { } y, PageWidth: > 0 and { } width, PageHeight: > 0 and { } height }
                && x >= 0 && x <= width && y >= 0 && y <= height)
            {
                cells[Cell(x, width), Cell(y, height)]++;
                plotted++;
            }
        }

        FinishScroll();
        var topPages = pages.OrderByDescending(row => row.Value).ThenBy(row => row.Key, StringComparer.Ordinal).Take(50)
            .Select(row => new HeatmapPage(row.Key, row.Value)).ToArray();
        var grid = from row in Enumerable.Range(0, GridSize) from column in Enumerable.Range(0, GridSize)
                   where cells[column, row] > 0 select new HeatmapCell(column, row, cells[column, row]);
        return Result<HeatmapReport>.Success(new HeatmapReport(topPages, query.Page, GridSize, clicks, plotted, grid.ToArray(),
            Depths.Select((depth, index) => new ScrollMilestone(depth, scroll[index])).ToArray()));

        void FinishScroll()
        {
            for (var index = 0; index < Depths.Length && Depths[index] <= sessionDepth; index++) scroll[index]++;
            sessionDepth = 0;
        }
    }

    private static bool MatchesDevice(string device, InteractionGeometry? geometry) => device == "all"
        || geometry?.ViewportWidth is > 0 and { } width && (device == "narrow" ? width < 768 : width >= 768);

    private static int Cell(double position, double size) => Math.Min(GridSize - 1, (int)(position / size * GridSize));
}
