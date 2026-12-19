# Metabase remaining areas — implementation plan

> REQUIRED: execute inline with executing-plans, one source-only review at the end. User explicitly forbids build, compilation, tests, installation, deployment and database execution. Preserve RAM, live processes and the dirty tree. No questions, no commits.

Goal: implement concrete additions in all eight remaining BI areas while preserving project, owner, row/column and content boundaries.

Architecture: extend the existing bounded BI engine and private Nitro BFF. External functions are disabled by default and operator-configured: server PDF through an isolated Gotenberg service, email through a fixed provider API, optional schema-only LLM suggestions. No new secrets, external requests, public reports or workers are activated during source editing. Existing admin-only shares retain their boundary; external embedding requires a distinct opt-in and scoped, short-lived capability.

Spec: docs/analytics/UI_AND_COVERAGE_REVIEW_FA.md, M01/M02/M06/M08/M10/M11/M12/M16 and current user request. These additions do not implement every commercial feature, arbitrary database driver, unlimited processing or cloud SLA.

- [x] M01: durable opt-in refresh schedules for existing approved HTTPS sources, bounded sequential worker and current-owner/CAS checks; retain failed snapshot and expose actual status.
- [x] M02: larger bounded model graphs and explicit one-to-many join mode; reject over-expansion and mark repeated measures nonadditive; preserve safe default unique joins.
- [x] M06/M08: scatter visualization and exact table drill/filter inspection on already-authorized snapshots; incomplete input and precision limitations explicit.
- [x] M10: real server PDF adapter, bounded input/output, no remote page loads; separate disabled optional service, keep browser print available.
- [x] M11: explicit allowed email recipients, opt-in external channel with durable attempted/accepted/unknown states; no blind resend of ambiguous sends, preserve internal inbox.
- [x] M12: external embed mode distinct from admin shares; exact origin restrictions, locked content snapshot, expiring/revocable token, current owner/policy/fingerprint and no query overrides.
- [x] M16: optional structured LLM suggestions with explicit per-request consent; schema only, no raw data or credentials; validate and authorize output, never auto-execute.
- [x] Source-only reviewer, fix actionable findings and document exact configuration and remaining gaps; no claims of execution or production readiness.

Review focus: cross-project secrets; recipient/origin escalation; stale policy/definition during async work; durable send uncertainty; bounded joins and nonadditive metrics; SSRF/network isolation; malformed model/provider output; disconnected service shown as unavailable, never successful or zero.

All checkboxes denote source changes only. Ruling: use native Node HTTP/FormData and optional self-hosted renderer, no added npm dependency or restore. Ruling: preserve SQL Server native guard; other SQL engines remain via approved HTTPS snapshots, not claimed as native drivers. Ruling: public embed is a separate disabled-by-default, scoped capability, not an expansion of existing admin shares. Source review findings were fixed; no runtime acceptance or revised 100% parity claim. Details: docs/analytics/METABASE_EXTENSIONS_FA.md.
