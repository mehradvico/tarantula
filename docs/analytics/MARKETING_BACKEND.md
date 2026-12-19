# Marketing analytics backend — 2026-11-27 source

`GET /v1/analytics/marketing?from=YYYY-MM-DD&to=YYYY-MM-DD` uses the existing secret `X-Tarantula-Read-Key`. The authorized project comes from that key; request parameters cannot override it. Missing/write/unknown keys return 401, invalid dates 400 and exhausted rate/concurrency budgets 429. Responses use `Cache-Control: no-store`.

No build, compiler, test runner or deployment was executed. The owner subsequently authorized and completed SQL installation on 2026-11-27; the financial source and reader permissions were verified. See [financial recovery and actual evidence](MARKETING_FINANCIAL_READINESS.md) and [delivery status](MARKETING_COMPLETION_20261127_FA.md).

## Response contract

JSON is camelCase. Missing amounts and identities remain null.

```ts
{
  from: string; to: string; timeZone: 'Asia/Tehran'; currency: 'IRT'; generatedAt: string;
  sources: { id: string; available: boolean; lastUpdatedAt: string|null; error: string|null }[];
  conversions: {
    id: string; type: 'purchase'|'booking_paid'; paymentId: string; paidAt: string;
    orderId: string|null; bookingId: string|null; firstObservedPaidAt: string|null;
    userKey: string|null; sessionId: string|null; anonymousId: string|null;
    source: string|null; medium: string|null; campaign: string|null; content: string|null; term: string|null;
    landingPage: string|null; device: string|null; city: string|null; vendorKind: string|null;
    vendorId: string|null; productId: string|null; serviceId: string|null; status: string;
    completedAt: string|null; cancelledAt: string|null; firstPaidAt: string|null;
    gross: number|null; discount: number|null; refund: number|null; netRevenue: number|null;
    directCost: number|null; deliveryCost: number|null; paymentCost: number|null;
    vendorShare: number|null; contribution: number|null;
  }[];
  sessions: {
    id: string; anonymousId: string|null; userKey: string|null; startedAt: string;
    source: string|null; medium: string|null; campaign: string|null; content: string|null; term: string|null;
    landingPage: string|null; device: string|null; city: string|null;
  }[];
  events: {
    id: string; sessionId: string; occurredAt: string; name: string;
    vendorId: string|null; productId: string|null; serviceId: string|null;
    experiment: string|null; variant: string|null; revision: number|null; paymentId: string|null;
  }[];
  truncated: boolean;
}
```

Dates are inclusive Tehran days, at most 366 days, converted to a half-open UTC interval. The console reserves 30 history days for attribution and permits at most 336 selected days. Conversions use paidAt; session membership uses the first retained pageview's received_at. Event membership uses received_at and exposes occurred_at. `lastUpdatedAt` is the last returned fact, not a sync heartbeat or SLA.

Each collection has a 10,000-row cap, with one extra row queried to detect truncation. SQL uses its configured read timeout. Each ClickHouse read has a 20-second server budget, 128 MiB memory budget and 2,000,000-row read limit with overflow failure. Requests read sources sequentially. Missing sources, failed reads and truncated input cannot become complete totals or financial ratios.

## SQL installation and financial meaning

Use the reviewed [owner installer](../pastil/marketing-financial-install-owner.sql), followed by [readiness](../pastil/marketing-financial-readiness.sql), through the database owner's approved reporting-database process. The canonical `marketing-conversions-readonly.sql` is a view definition with helper dependencies, not the complete installation entry point.

The installer updates four additive views transactionally, checks the full 23-column contract and verifies `tarantula_reader` using impersonation and effective read-only permission checks. It never creates users, broadens grants, changes application data or enables flags. Runtime credentials remain SELECT-only and the runtime reader queries approved views.

Only `IsSuccess=1`, non-null `AppliedDate` and `GatewayStatus='APPLIED'` qualify. TEST_APPLIED, unapplied callbacks and unverified legacy states do not qualify. One earliest applied payment per target is the canonical conversion. Multiple APPLIED payments preserve one conversion but withhold ambiguous gross, discount and net instead of blindly summing cash or selecting an incomplete receipt.

All Vendor output uses active, approved, non-deleted `AnalyticsEligibleVendors`. Mixed eligible/ineligible orders fail closed. Multi-Vendor money is not assigned to a guessed Vendor. Booking targets include Clinic/Groomer/Coach/Pansion/School; payer and target ownership must agree. Cancellation preserves conversion history.

Money is IRT. Net revenue is original gateway+wallet funding minus matched committed refunds, attached to the original paid date. It is not platform commission, profit, whole service GMV or refund-date cash flow. The audited refund resolver includes exact order/refund keys, approved committed booking requests and supported legacy credits. Missing optional workflow coverage, unresolved package ownership and deposit-restore ambiguity withhold affected booking values. See the financial recovery document for exact lineage and limitations.

Direct/delivery/payment costs, Vendor share and contribution remain unavailable without a reconciled cost source. Catalogue prices and mutable commission fields do not establish these costs. FirstObservedPaidAt is observed supported history across all Vendor states. Certified FirstPaidAt stays null by default. The tarantula schema extended property MarketingLifetimeHistoryVerified must also equal 1 after recorded owner certification; absence is false and protects older API versions. `Pastil:MarketingHistoryCoverageVerified` requires recorded owner/finance certification and still respects per-payer legacy-history guards. The compose setting `PASTIL_MARKETING_HISTORY_COVERAGE_VERIFIED` defaults false.

## Identity, consent and exact reconciliation

User/session/anonymous/event keys use project- and kind-separated HMAC-SHA256 with the existing secret read key. Rotation changes pseudonyms. Raw account/session IDs, names, contact/address, callback tokens and free-form properties never leave the adapter. The console removes account and anonymous keys before returning report details.

The optional Pastil payment context records consented SDK identifiers once in the payment-creation transaction, only for an authenticated payer-owned supported target. Capture defaults off and requires its separately reviewed table first. The reporting installer produces an empty typed helper if the table is absent; rerun the installer after adding it. Duplicate/ambiguous context keys fail closed. Conversion session/anonymous keys use exactly the same HMAC domains as ClickHouse. No linkage is guessed from amount, proximity, IP or names.

Session User linkage requires exactly one distinct account observed with full consent. No account, weaker consent or shared-account ambiguity produces a User link. Device is a coarse category from a consented first pageview. Session city remains unknown; conversion city is the current public Vendor city. Dynamic landing paths are withheld; raw URL queries and agents are not returned. Product-level financial allocation remains unavailable without immutable reconciled item facts.

The browser receipt flow verifies current authenticated ownership, actual target ownership and the earliest strict APPLIED receipt for that target across all history before emitting `purchase`/`booking_paid` with canonical `payment_id`, under analytics/full consent. Collector IDs include project, anonymous/session boundary, event name and payment ID; linked-event properties are restricted and URL/referrer/agent are removed. Public client events remain untrusted telemetry. Exact quality reconciliation requires event name, payment ID **and the explicitly captured checkout session**; guessing another numeric payment ID cannot establish a match. A callback in a new session and old events without IDs remain unmatched. The browser receipt must be at most 24 hours old; later debt/retry payments are not new conversions. Financial conversion counts always come from SQL.

CAC/ROAS additionally require an explicit spend row for every inclusive calendar day in each summary scope. Partial imported spend stays visible but does not produce these ratios. Trend scopes are clipped to the selection; campaign scopes use the full selection. Calendar coverage alone does not certify all platforms/accounts/campaigns. Vendor/city filters lack verified session/event dimensions; their funnel rates are withheld and UI/export masks broader step counts.

Experiment exposure uses valid published revision metadata and consented facts; outcomes are descriptive and do not invent significance or a winner. No experiment was published. [Legacy browser money](LEGACY_BROWSER_MONEY.md) is separately nullable when event amount/unit is missing and does not replace verified SQL finance.

## Acceptance

Tests were authored but not executed. The owner must build the changed Pastil API/payment app, webapp, Tarantula API and console, and publish the SDK source through the existing process where needed. Review SQL plans/budgets on the approved reporting copy. Reconcile an authorized real purchase and each booking/refund/package/restore path, consent downgrade, wrong owner, retry and missing-source cases. Neither a source diff nor a successful metadata probe establishes live financial acceptance.
