# Autonomous remaining phases implementation plan

> For agentic workers: use superpowers:executing-plans inline, tests first and one focused review after each subsystem. Do not spawn parallel implementation agents. Owner explicitly opted out of questions and authorized necessary API upload on2026-11-22.

**Goal:** Progress through the remaining documented BI, growth and app-platform phases, delivering usable tested vertical slices and publishing ready API changes autonomously.
**Architecture:** Preserve the existing .NET9 data plane, Nuxt4 admin-only control plane and bounded ClickHouse/readonly business readers. Durable control-plane definitions use the existing persistent console volume until a transactional store is introduced. Privileged/paid external infrastructure must not be invented or enabled without available credentials; continue independent work and record precise limits.
**Spec:** docs/PRODUCT_SCOPE_FA.md; docs/analytics/PHASE3_FA.md. Every phase retains its real acceptance criteria; a small prototype must not be called full Firebase equivalence.

## Global constraints

- Latest owner authorization supersedes the old no-build restriction where required for API publication. Release/deploy services sequentially, bound memory, preserve working server configuration and previous image for rollback.
- Keep User/Vendor rules, active/approved/nondeleted Vendor policy, private read keys, admin-only UI, project namespaces, consent, no manufactured production purchases.
- Default to existing language/framework and dependencies. Read current official primary docs when a new external protocol/library is needed. No messages to external people or paid resource provisioning.
- No git resets/commits/pushes, no deleting other tasks or services. Tests use unique isolated fixtures and remove them. Report code/test/deployment separately.
- All new interface text in Persian and English, logical RTL/LTR CSS, compact existing typography, no untranslated business data names.

## Current slice

- [x] Aggregate BI catalog/rules/SQL/API, browser explorer/charts and saved20-revision configurations.
- [x] Real ClickHouse and LocalDB fixtures, query capacity/cancellation,84 application/API tests,36 console tests and11 infrastructure tests pass. API publication started separately.

## Phase3: finish BI

### Next vertical slice: dashboard composition

Files: shared/dashboards/definition.ts (validated layout/card references and shared days); server/utils/dashboardDefinitions.ts (project-scoped atomic CRUD/revisions); server/api/dashboards/* (authenticated same-origin CRUD); app/pages/dashboards.vue (builder); tests/dashboard*.test.mjs; runtimeConfig/compose data-file path; menu/translations/docs.

Interfaces: DashboardSpec {days:7|30|90,columns:1|2|3,cards:{id,reportId,title}[]}; saved card references a current saved exploration owned by this project. GET /api/dashboards/{id}/results executes at most two report requests concurrently and applies shared days without changing saved report definitions. Invalid/missing/deleted references remain explicit per-card errors. No stored report result cache or fake zeros. Maximum20 dashboards/project,12cards/dashboard; version conflicts409. Resize mobile to one column; reorder with accessible up/down controls.

- [x] Red tests for card/ref/limits, project boundaries, deleted source and per-card failure, concurrency<=2, shared days, revision conflict, bilingual actual Vue builder.
- [x] Implement pure definition validation and persistence, then private BFF results; red/green tests after each unit.
- [x] Implement compact bilingual dashboard builder/view and saved state, update navigation/config/docs.
- [x] Review, regression and BI API/panel publication verified; live evidence recorded.

### Remaining BI deliverables (separate detailed plans before code)

- [ ] Configurable readonly connectors with private credential storage, approved hosts/schemas, schema discovery and test connection; existing Pastil adapter remains protected.
- [ ] Shared metric/model definitions and bounded readonly SQL with project/data permissions, no arbitrary operational write access.
- [ ] Content organization/drill-through/export, durable audit, result caching and BI acceptance based on a real analyst-created dashboard.

## Phase4: growth

- [ ] Remote Config: versioned typed parameters, explicit targeting/percentage rollout, deterministic assignment, rollback, authenticated admin management and public read-only fetch with project write key; SDK cache and offline defaults.
- [ ] A/B: stable salted assignment, exposure logging with consent, objectives, valid statistical report with sample uncertainty and no premature winner claims.
- [ ] In-app messages: trigger/priority/caps/opt-out, templates free of arbitrary script, SDK presentation and conversion reporting.
- [ ] Push: device-token consent/registration and segment/send/delivery; use configured real provider, otherwise a correctly identified disabled transport rather than false delivery.
- [ ] Alerts: saved metric predicates, scheduler/deduplication/notification channel configuration. Do not send external messages without explicit applicable authorization.
- [ ] Fixture acceptance: deterministic assignments, config rollback, consent/offline, no duplicate exposures/sends, project separation and rate/size quotas.

## Phase5: app platform

Plan each subsystem independently with a deployable API/SDK and documented quotas before implementation. This is larger than remaining BI/growth combined; preserve acceptance rather than declaring wrappers complete.

- [ ] App auth and session lifecycle: providers, MFA/recovery, administration and SDK; do not reuse Pastil admin auth as customer auth.
- [ ] Document/realtime stores: durable project partitioning, explicit access rules/indexes/subscriptions/presence/offline reconciliation.
- [ ] Object storage: authenticated upload/download, metadata, MIME/size/quotas and isolation; no executable public uploads.
- [ ] Functions/queues/triggers/retry/observability in an isolated runtime; hosting/deploy/preview/rollback; no running arbitrary code in the API process.
- [ ] App integrity/abuse protection, model gateway/quotas and extensions lifecycle with configured infrastructure.
- [ ] Crash/performance event SDK, safe scrubbing/grouping, release metrics and admin views; release distribution/test infrastructure with actual available providers.
- [ ] Acceptance for each service: security/quotas/backup+restore, fixtures, SDK integration and honest operational SLA/status.

## Review focus

- Deleted or changed saved-report references must not resurrect stale histories/results.
- Client disconnect and per-card errors must not consume unbounded upstream work.
- Raw SQL, uploads and functions must not escape the project or readonly/isolated boundary.
- SDK consent/opt-out and offline fallback must be real, deterministic and testable.
- Missing credentials/provider/dependency must show unavailable, never successful delivery/storage/protection.


Ledger2026-11-22: API aggregate slice published and all3live sources200 (PHASE3_QUERY_LIVE_CHECK.json). Dashboard source/review43console tests,34SFC and724translations pass; panel publication in progress. Ruling: autonomous delivery authorization includes publishing the ready console needed to use the API; preserve runtime secrets and old images. Build heap1536MiB, services sequential. No production financial data manufactured.


Ruling2026-11-22: BI query/dashboard acceptance is a usable delivered slice; remaining connector/SQL/models/RBAC are still open. Advance the independent Remote Config growth foundation next (2026-11-22-remote-config.md), then app observability, retaining all unfulfilled phase acceptance. This follows the owner's request to progress through the final phase without pretending full Firebase/Metabase parity.


Ledger2026-11-22: Remote Config reviewed/tested52console+38SDK, publication started; no live flags created. App diagnostics detailed plan written next (2026-11-22-app-diagnostics.md) to advance an independent Phase5 foundation. Advanced BI/connectors/SQL/models/RBAC and remaining growth services remain open; no full-phase completion claim.


Ledger2026-11-22 final delivery update: diagnosticsAPI/panel/SDK published; source tests34Domain/64Application/33API/14Infra plus isolatedCHfixture,50SDK; monitoring source/private endpoint200with0real events. WebsiteSDKpublished and productionHTML/runtime/CSP/SDKchunk verified; no synthetic production telemetry. WebappvendoredSDKsource +6targeted tests ready, but full build exceeded2GiB,3GiB and3GiBwithoutsourceMaps. Preserve memory cap and existing productionwebapp; no published-webapp claim. RemoteConfig/CDN4xx rewrite documented (edgeNOCACHE;SDKfallback). Internalmetric alerts source reviewed with13focused tests/69console regression/37SFC/863translations and strict servertypes; console publication verified (five live routes200 and private data401; DELIVERY_LIVE_CHECK.json). Coverage20/54=37.0%, still3partial development phases; first real attributed purchase reconciliation remains open.

Ledger2026-11-22 Phase4 source-only completion: experiment measurement/private API, historical confidence reports, in-app publication/SDK/caps, encrypted device enrollment/FCM outbox/receipt, optional signed webhook alerts integrated and source-reviewed. User explicitly forbids build/compiler/test/deploy; no operational closure or full Firebase parity claimed. Current scope and owner-run prerequisites: docs/analytics/PHASE4_SOURCE_COMPLETION_FA.md.
