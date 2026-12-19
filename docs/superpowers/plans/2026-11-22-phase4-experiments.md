# Phase4 — first experiment slice

> Updated source scope: docs/analytics/PHASE4_SOURCE_COMPLETION_FA.md covers measurement, in-app, push and webhook integration. Earlier pending-slice notes below are historical, not the current source inventory. No new execution/deployment acceptance.

Inline source-only implementation. Current user asks to finish Phase3 and move to Phase4. Builds, compilers, tests and deployment remain owner-run. No new live experiment or user event is created by tooling.

Design: separate bounded, project-scoped experiment drafts/published snapshots in the existing control-plane volume. Owners explicitly publish/stop with optimistic versions. A public write-key/origin-protected route returns published definitions only. Stable salted assignment includes immutable experiment revision; it is an experience choice, never authentication. SDK consent analytics/full only, no user IDs, fetch<=once/minute, timeout5s, bounded cache24h and reset/withdrawal cleanup. Choosing a variant never records an exposure. The host explicitly records exposure after displaying it; deduplicate per session+experiment revision. No automatic statistics or winner claims until a server-side attribution/report slice is implemented.

- [x] Pure definition validation, weighted deterministic assignment, source test cases (not executed).
- [x] Atomic owner-only draft/publication store and bounded same-origin APIs; public read has real key/origin/rate gates.
- [x] Compact bilingual draft/publication screen; no active experiment created automatically.
- [x] SDK fetch/cache/assignment/explicit exposure with consent and teardown.
- [x] Source review/fixes and truthful limitations/status documentation.

Remaining Phase4: experiment exposure-to-objective reporting and uncertainty, in-app templates/caps/conversion, actual provider-backed push registration/send/delivery. Existing Remote Config and internal metric alerts are prior delivered foundations. A disabled transport must not be reported delivered.

Source ledger: first experiment slice implemented and read-only reviewed. Revision-token exposure, nonpersonal event envelope and real objective-name grammar findings fixed. Test source exists but was not run. No published SDK/panel/API or live experiment claim. See docs/analytics/PHASE4_EXPERIMENTS_FA.md. Remaining Phase4 report/message/provider requirements stay open.
