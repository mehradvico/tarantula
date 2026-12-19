namespace Tarantula.Application.Journeys;

internal enum PaymentEvidence { None, TechnicalError, OutcomeUnknown, CheckoutFailure, PaymentFailure }

internal sealed class SessionConversion(string[] stages)
{
    private DateTimeOffset _lastStageAt = DateTimeOffset.MinValue;
    private (string Key, string RecoveryEvent)? _issue;
    private PaymentEvidence _evidence;

    public int Stage { get; private set; }
    public DateTimeOffset? PaymentStartedAt { get; private set; }
    public bool Completed { get; private set; }
    public bool CompletedAfterStart { get; private set; }
    public string? Feedback { get; set; }
    public string? PrePaymentIssue => _issue?.Key;

    public void ObserveStage(string name, DateTimeOffset at)
    {
        var index = Array.IndexOf(stages, name);
        if (index < 0) return;

        if (index == Stage && at > _lastStageAt)
        {
            Stage++;
            _lastStageAt = at;
        }

        if (_issue is { } issue && index >= Array.IndexOf(stages, issue.RecoveryEvent)) _issue = null;

        if (index == stages.Length - 2 && (PaymentStartedAt is null || at > PaymentStartedAt))
        {
            PaymentStartedAt = at;
            _evidence = PaymentEvidence.None;
            Feedback = null;
        }
        else if (index == stages.Length - 1)
        {
            Completed = true;
            CompletedAfterStart |= PaymentStartedAt is { } started && at > started;
        }
    }

    public bool IsPaymentActive(DateTimeOffset at) => PaymentStartedAt is { } started && started < at && !CompletedAfterStart;

    public void ObserveIssue(string key, string recoveryEvent) => _issue = (key, recoveryEvent);

    public void ObserveEvidence(PaymentEvidence evidence)
    {
        if (evidence > _evidence) _evidence = evidence;
    }

    public string Outcome => Feedback ?? (_evidence switch
    {
        PaymentEvidence.PaymentFailure => "payment_failed",
        PaymentEvidence.CheckoutFailure => "checkout_failed",
        PaymentEvidence.OutcomeUnknown => "outcome_unknown",
        PaymentEvidence.TechnicalError => "technical_error",
        _ => "no_signal"
    });
}

internal sealed class ConversionTotals(string[] stages)
{
    private readonly int[] _stages = new int[stages.Length];
    private readonly Dictionary<string, int> _outcomes = new(StringComparer.Ordinal);
    private readonly Dictionary<string, int> _issues = new(StringComparer.Ordinal);

    public int Completions { get; private set; }
    public int PaymentStarts { get; private set; }
    public int CompletedPayments { get; private set; }
    public int PendingPayments { get; private set; }
    public IReadOnlyList<AnalyticsCount> Funnel => stages.Select((key, index) => new AnalyticsCount(key, _stages[index])).ToArray();
    public IReadOnlyList<AnalyticsCount> Outcomes => Counts(_outcomes);
    public IReadOnlyList<AnalyticsCount> PrePaymentIssues => Counts(_issues);

    public void Add(SessionConversion session, bool recent)
    {
        for (var index = 0; index < session.Stage; index++) _stages[index]++;
        if (session.Completed) Completions++;

        if (session.PaymentStartedAt is null)
        {
            if (!recent && !session.Completed && session.PrePaymentIssue is { } issue) Increment(_issues, issue);
            return;
        }

        PaymentStarts++;
        if (session.CompletedAfterStart) CompletedPayments++;
        else if (recent) PendingPayments++;
        else Increment(_outcomes, session.Outcome);
    }

    private static void Increment(Dictionary<string, int> counts, string key) => counts[key] = counts.GetValueOrDefault(key) + 1;

    private static AnalyticsCount[] Counts(Dictionary<string, int> counts) => counts.OrderByDescending(row => row.Value)
        .ThenBy(row => row.Key, StringComparer.Ordinal).Select(row => new AnalyticsCount(row.Key, row.Value)).ToArray();
}
