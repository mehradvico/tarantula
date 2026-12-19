# Versioned shared BI metrics implementation plan

> Execute inline. Owner runs all builds, compilation and tests. Source-only changes outside the running console watcher; no restore, deployment or runtime calls.

Goal: deliver reusable, versioned definitions and bounded queries for shared metrics over the three approved BI sources. This is the code-owned semantic foundation of M04, not an assertion that user-editable models/relationships/RBAC are complete.

Architecture: Application contains the fixed v1 model registry, localized dimension/metric labels, additive/distinct metadata and count/ratio definitions. Model queries compile into existing BiQuerySpec, then reuse GetBiReportHandler for validation, project isolation, eligible-Vendor scope, clock and source errors. Values serialize as exact invariant strings; denominator0 gives null; ratio precision4 decimal places with midpoint-to-even rounding. No expressions, SQL, identifiers or unapproved sources supplied by the caller are evaluated.

Models: web_behavior/events (events,users,sessions,page_views,events_per_session,views_per_session); product_commerce/product_sales (orders,units,units_per_order); service_reservations/service_bookings (bookings). Version1 is pinned explicitly in requests. Pastil-only models stay invisible to other projects. Total counts/units additive; distinct counts and ratios nonadditive. Labels fa/en; business dimension values unchanged.

Sort is restricted to selected dimensions or count metrics whose raw measures are in the query. Sorting/filtering derived ratios is rejected because pre-limiting a raw source cannot produce a truthful global ratio ranking. The source query/sort is returned explicitly. Existing bounds: days7/30/90,dimensions<=2,metrics1..4,filters<=5,limit1..1000; raw dependency union<=4. Missing source values or negative counters fail503; no fake ratio zero. Query is private and shares the two-permit BI limiter.

Files: Application/Reporting/BiSemanticModels.cs,GetBiMetrics.cs; Api/Endpoints/BiSemanticEndpoints.cs; Application DI and API route map. Focused Application/API test sources are written for owner execution only. No console files touched.

- [x] Add registry/contracts and source-scoped catalog.
- [x] Implement validated/auth-first translation and exact metric computation.
- [x] Wire private API/DI and write focused tests without running them.
- [x] Read-only code review, documentation and honest pending acceptance state.

Remaining after this foundation: editable/shared model administration, joins/relationships and lineage, data/content RBAC and UI integration. Existing approval rejection of stopping localhost watcher is respected.

Static review bi_export_source_review found no concrete P1/P2 in semantic metrics or test source. Build/compiler/tests/restore/runtime/deployment were not executed. Source-only acceptance pending owner checks.
