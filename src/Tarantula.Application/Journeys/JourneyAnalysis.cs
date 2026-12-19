using System.Text.RegularExpressions;
using Tarantula.Application.Abstractions;

namespace Tarantula.Application.Journeys;

internal sealed partial class JourneyAnalysis(DateTimeOffset until, string? startPage = null)
{
    private const int Steps = 5;
    private const int VisibleBranches = 5;
    private readonly Dictionary<string, Node> _entries = new(StringComparer.Ordinal);
    private readonly List<Visit> _visits = [];
    private (string SessionId, string AnonymousId)? _session;
    private DateTimeOffset _lastActivity;
    private string? _currentPage;
    private bool _hasError;
    private bool _beyondDepth;
    private int _sessions;
    private int _errorSessions;

    public void Add(JourneyEvent row)
    {
        var key = (row.SessionId, row.AnonymousId);
        if (_session != key)
        {
            FinishSession();
            _session = key;
        }

        _lastActivity = row.SessionLastActivity ?? row.OccurredAt;
        var name = CommerceEvents.CanonicalName(row.Name);
        if (name == "$pageview" && PagePath(row.Url) is { } page && page != _currentPage)
        {
            if (startPage is not null && _visits.Count == 0 && page != startPage) return;
            _currentPage = page;
            if (_visits.Count < Steps)
            {
                _visits.Add(new Visit(page));
            }
            else
            {
                _beyondDepth = true;
            }
        }
        else if (_currentPage is not null && (IsError(name) || IsInteraction(name))
            && (PagePath(row.Url) is not { } eventPage || eventPage == _currentPage))
        {
            if (IsError(name))
            {
                _hasError = true;
                if (!_beyondDepth) _visits[^1].Errors.Add(name);
            }
            else if (!_beyondDepth)
            {
                _visits[^1].Interactions.Add(name);
            }
        }
    }

    public JourneyReport Complete(DateTimeOffset from)
    {
        FinishSession();
        var entries = Visible(_entries);
        return new JourneyReport(from, until, _sessions, _errorSessions, _sessions - entries.Sum(node => node.Sessions), entries, startPage);
    }

    private void FinishSession()
    {
        if (_visits.Count == 0)
        {
            return;
        }

        _sessions++;
        if (_hasError)
        {
            _errorSessions++;
        }

        var branches = _entries;
        for (var index = 0; index < _visits.Count; index++)
        {
            var visit = _visits[index];
            if (!branches.TryGetValue(visit.Page, out var node))
            {
                node = new Node();
                branches.Add(visit.Page, node);
            }

            node.Sessions++;
            if (visit.Errors.Count > 0)
            {
                node.ErrorSessions++;
                foreach (var error in visit.Errors)
                {
                    node.Errors[error] = node.Errors.GetValueOrDefault(error) + 1;
                }
            }
            foreach (var name in visit.Interactions)
            {
                node.Interactions[name] = node.Interactions.GetValueOrDefault(name) + 1;
            }

            if (index + 1 < _visits.Count || _beyondDepth)
            {
                node.Continued++;
            }
            else if (_lastActivity <= until.AddMinutes(-30))
            {
                node.Exited++;
            }
            else
            {
                node.Pending++;
            }

            branches = node.Next;
        }

        _visits.Clear();
        _currentPage = null;
        _hasError = false;
        _beyondDepth = false;
    }

    private static IReadOnlyList<JourneyStep> Visible(Dictionary<string, Node> branches) =>
        branches.OrderByDescending(pair => pair.Value.Sessions)
            .ThenBy(pair => pair.Key, StringComparer.Ordinal)
            .Take(VisibleBranches)
            .Select(pair =>
            {
                var (page, node) = pair;
                var next = Visible(node.Next);
                var other = node.Next.Values.Sum(child => child.Sessions) - next.Sum(child => child.Sessions);
                var errors = node.Errors.OrderByDescending(error => error.Value)
                    .ThenBy(error => error.Key, StringComparer.Ordinal)
                    .Take(10)
                    .Select(error => new JourneyError(error.Key, error.Value)).ToArray();
                var interactions = node.Interactions.OrderByDescending(row => row.Value)
                    .ThenBy(row => row.Key, StringComparer.Ordinal)
                    .Select(row => new JourneyInteraction(row.Key, row.Value)).ToArray();
                return new JourneyStep(page, node.Sessions, node.Continued, node.Exited, node.Pending,
                    node.ErrorSessions, other, errors, next, interactions);
            }).ToArray();

    private static bool IsError(string name) =>
        name is "$error" or "$javascript_error" or "$unhandled_rejection" or "error" or "api_error" or "checkout_error"
        || name.EndsWith("_failed", StringComparison.Ordinal);

    private static bool IsInteraction(string name) =>
        name is "$click" or "$rageclick" or "add_to_cart" or "begin_checkout" or "purchase"
            or "booking_started" or "booking_slot_selected" or "booking_payment_started" or "booking_paid" or "checkout_outcome_unknown";

    internal static string? PagePath(string? url)
    {
        if (!Uri.TryCreate(url, UriKind.Absolute, out var uri) || uri.Scheme is not ("http" or "https"))
        {
            return null;
        }

        // The journey reports routes. Remove query strings and collapse common dynamic identifiers.
        var segments = uri.AbsolutePath.Split('/', StringSplitOptions.RemoveEmptyEntries)
            .Select(segment => DynamicSegment().IsMatch(segment) || segment.Length > 64 ? ":id" : segment);
        return "/" + string.Join('/', segments);
    }

    internal static bool ValidPageFilter(string page) => page.Length is > 0 and <= 512 && page[0] == '/'
        && !page.StartsWith("//", StringComparison.Ordinal) && page.IndexOfAny(['?', '#', '\\']) < 0 && !page.Any(char.IsControl);

    [GeneratedRegex(@"^(?:\d+|[\da-fA-F-]{16,})$|@|%40|\d{7}", RegexOptions.CultureInvariant)]
    private static partial Regex DynamicSegment();

    private sealed record Visit(string Page)
    {
        public HashSet<string> Errors { get; } = new(StringComparer.Ordinal);
        public HashSet<string> Interactions { get; } = new(StringComparer.Ordinal);
    }

    private sealed class Node
    {
        public int Sessions;
        public int Continued;
        public int Exited;
        public int Pending;
        public int ErrorSessions;
        public Dictionary<string, int> Errors { get; } = new(StringComparer.Ordinal);
        public Dictionary<string, int> Interactions { get; } = new(StringComparer.Ordinal);
        public Dictionary<string, Node> Next { get; } = new(StringComparer.Ordinal);
    }
}
