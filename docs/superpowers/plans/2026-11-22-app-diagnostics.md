# App diagnostics implementation plan

> For agentic workers: use superpowers:executing-plans inline. Owner requests autonomous progress through final phase, necessary API publication authorized. Tests first; one focused final review after the whole subsystem.

**Goal:** Begin the app-platform phase with usable web error and performance monitoring, a privacy-restricted SDK/ingest contract and admin reports by release.
**Architecture:** Diagnostic events use the existing consent-first ingest/ClickHouse pipeline. A dedicated server sanitizer strips everything except approved structured fields, and readonly reports aggregate exact counts/quantiles by configured project and app version. The existing Nuxt BFF protects the read key. No new database/cloud provider, raw stack/message collection or background heavyweight service.
**Spec:** docs/PRODUCT_SCOPE_FA.md F16/F17; remaining-phase roadmap. This is the first web observability slice, not full Phase5 or native Crashlytics equivalence.

## Global constraints and sequencing ruling

- Ruling: deliver independent app observability after the Remote Config foundation while remaining advanced BI and growth/A-B/push/in-app requirements stay explicitly open. The owner asked to advance through the final phase; do not mark earlier phases complete to do so.
- Never collect raw error message/stack/rejection body, request/response body, headers, credentials or personal User/Vendor metadata in these events. Only approved error type, public JS/wasm script path, numeric line/column, metric/value and public app version.
- Only analytics/full consent. Server independently strips unknown properties and diagnostic UserId/VendorId/UserAgent/Url/Referrer, retains anonymous/session IDs only for aggregate impact. None/anonymous diagnostics are dropped.
- SDK opt-in diagnostics configuration; cap20 errors/minute and20 resource timings/minute/page,5% default performance sample configurable0..100. Script path must be a bounded ASCII public .js/.mjs/.wasm path with no query, dot-dot, credentials or email. Unknown location is explicit.
- Metric registry: navigation_duration,ttfb,dom_content_loaded,load,fcp,lcp,network_duration (milliseconds0..3600000); cls (score0..100). Values finite, app version /^[A-Za-z0-9][A-Za-z0-9._+-]{0,63}$/ or unknown. No raw endpoint URL in metrics.
- Readonly reports: days7/30, optional exact version<=64; error groups max100, performance groups max1000 plus sentinel; summary distinct impacts computed from raw facts. Project from private read key, auth first,20s/128MiB/1thread and existing expensive-query concurrency2. Unavailable=>503, never fake zero. Query values parameterized.
- No synthetic production errors/performance/purchases to make a dashboard look populated. Fixtures isolated/bounded and removed. All interface text Persian/English, logical RTL/LTR and compact fonts.

## Files/interfaces

- Domain/Events/DiagnosticSanitizer.cs: IsDiagnostic(name), Sanitize(TrackedEvent) -> event|null; JSON whitelist and consent/metadata minimization. IngestEventsHandler applies after general consent; invalid_diagnostic rejection, lower-consent drop.
- Application/Diagnostics/{DiagnosticContracts,GetDiagnostics}.cs: DiagnosticSpec(kind,days,version); IDiagnosticsReader.ReadAsync(project,spec,at,ct); report aggregates errors or metric rows with available/truncated and generatedAt. Registry definitions are fixed and tested against SDK names.
- Infrastructure/ClickHouse/ClickHouseDiagnosticsReader.cs: bound project/window/version; valid-property-only raw aggregate summaries and limited grouped rows; cancellation and availability.
- API/Endpoints/DiagnosticEndpoints.cs: GET /v1/diagnostics?kind=errors|performance&days=7|30&version=...; private read key, no-store, existing2permit limiter. DI and Program registration.
- sdk/web/src/diagnostics.ts: installDiagnostics(client,options,window) returns cleanup; pure sanitizeError/metric payloads, safe error/unhandledrejection hooks, bounded PerformanceObserver/navigation/paint/network/CLS, cleanup and consent checks at emission. types/index optional diagnostics wiring.
- console/server/api/diagnostics.get.ts + utils/diagnosticsSource.ts: approved params, private key forwarding, abort and explicit unavailable/new-API messages.
- console/app/pages/monitoring.vue: kind/7|30/version filters, impact and grouped rows, exact metric units/quantiles, raw public versions/locations, no identity fields. Menu/translations/docs.

## Tasks

- [x] Domain/handler red tests for secret/message/stack stripping, consent/drop, location/version/metric bounds; implement and green.
- [x] Application/API red auth/window/version/source-failure/concurrency tests; implement contracts/handler/endpoints/DI; green.
- [x] Real isolated ClickHouse fixture: two visitors/shared session, release filters, metric p50/p95, invalid old events, foreign project and zero vs source unavailable; implement reader; fixture cleanup.
- [x] SDK red tests: raw secret-bearing errors never sent, malformed stacks/URLs, no diagnostics before consent, throttle/sample/cleanup/observer/navigation behavior; implement; SDK regression/typecheck.
- [x] BFF + actual bilingual Vue filter/abort/render tests, implement monitoring page and navigation.
- [x] Publish reviewed API+panel sequentially; live checks recorded. Consumer SDK sources updated with consent/attribution/lifecycle tests; website published and verified. Webapp release remains blocked by bounded build-memory capacity and is not claimed published.

## Review focus

- Throwing Error getters and malicious/oversized script URLs must never throw into the app or expose raw messages.
- Historic unsanitized special events must not leak text through the new reader.
- Repeated pagehide/visibility events must not duplicate final web-vital samples; cleanup removes every observer/listener.
- Quantiles across unlike metrics/releases must never be presented as one grand latency; unique impacts are direct raw counts.
- Server source failure and no diagnostic records must remain distinguishable.
