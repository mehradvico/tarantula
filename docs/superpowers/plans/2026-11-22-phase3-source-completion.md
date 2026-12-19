# Phase3 BI source completion

> Inline implementation; no builds, compilers, package installs/restores, automated tests, runtime checks or deployments. Owner performs verification. Preserve existing dirty work. Read-only scoped reviewer agents only where the review skill requires them; no parallel builders.

Goal: implement the remaining BI application code against M01–M16, with a usable bilingual control plane; source-complete and operational acceptance are separate. Do not close a criterion with a stub, fake source/delivery or documentation alone.

Design: existing readonly aggregate/SQL API remains authoritative. Nuxt adds a bounded project workspace on its existing definition volume (derive filename from reportsFile; no runtime-config reload needed), a content library, versioned models and guarded execution, per-admin policy, imports/explicitly approved readonly JSON API sources, private exports/print-to-PDF, pinned revocable sharing/embed, internal report subscriptions and durable mutation audit. Existing reports/dashboard/SQL routes must enforce the same policy so alternative routes cannot bypass it. Default legacy mode preserves existing Pastil-admin access; activating policy pins at least one owner and then defaults to deny for other admins. Policy never creates a Pastil account or grants a Vendor portal.

Model engine: up to3readonly inputs/2forward inner-or-left many-to-one joins, reject duplicate right keys and incomplete/truncated join inputs; bounded safe arithmetic parser, no eval/JS/SQL interpolation. Up to16output fields and1000rows; exact rational arithmetic with bounded BigInt intermediates and explicit decimal rounding/null division. Source permissions apply before model evaluation. No false global derived ranking over a truncated source.

Data sources: existing approved readonly SQLServer connector; CSV/JSON upload (<=256KiB,1000rows,32columns,4096units/cell), and explicitly operator-approved HTTPS GET JSON endpoints only (no redirect, credentials encrypted, public DNS pinned,10s/512KiB/concurrency2). No unconfigured network destination/protocol is enabled. No import of production connection secrets.

Content/security:20folders, bounded metadata/tags/ownership, search across reports/SQL/dashboards/models. Owner/analyst/viewer roles; locked source-row predicates and allowed columns intersect every aggregate/model request. Raw SQL is owner-only when policy enabled. Restricted admins are denied legacy non-BI analytics/business endpoints to avoid bypass. Content permission applies to direct IDs, dashboard children, saved revisions, exports and shares. Same-origin bounded writes; optimistic workspace/model versions. No caller-provided actor/project/path/key.

Audit/cache: mutation journal stored atomically beside the definitions it describes using reserved project keys, HMAC chain and before/after hashes; no SQL, credentials or raw row/filter values in audit.1000entries/file,4MiB total definition file quota. No claim of external rollback-proof storage. Cache15s,32entries/8MiB, includes principal/policy/query and never failures; policy reads happen before cache lookup.

Sharing: random bearer token returned once, only hash stored; revocable/expiring<=7days, pinned content version + locked query, creator's current permissions checked on every use; no visitor query overrides. Allowed origins/CSP and no-store/no-referrer/noindex; template-escaped static share/print HTML, safe CSV and existing XLSX endpoint; print dialog produces PDF. No public raw SQL credential access. Internal subscriptions only, bounded/deduplicated inbox; external transport absent is not successful delivery.

UI: retain compact black/orange RTL/LTR world; normal accessible selects/search, actual loading/error/empty/permission/conflict states. Add library/model/source/access/audit/history/share/subscription/assistant panels and viewer; integrate drill-through/export and dashboard tabs/shared typed filters. Assistant is deterministic supported-language query interpretation with review-before-run, explicitly not an LLM. Geographic view must use actual referenced geometry, with unmapped data explicit. No big animation except the user-requested existing logo intro on authenticated document load.

Logo steering: existing AdminLoginMotion assets reused; initial authorized app load/refresh triggers once, successful login remains supported, internal navigation does not replay. Source edit only. Latest explicit UI request authorizes editing panel source; no build/start/stop command is run, localhost remains untouched.

- [x] Core schemas, exact expression/table engine, model validation and content/source types.
- [x] Persistent workspace, access enforcement, atomically signed audit and scoped cache.
- [x] Source readers, content execution, drill-through, exports, sharing/print and internal subscriptions.
- [x] Existing route/store integration including direct-ID/data/SQL/dashboard bypass prevention.
- [x] Bilingual UI, metadata/library/models/source/security/history/share tools, dashboard parameters/tabs and chart/assistant integration.
- [x] Read-only reviews and fixes; document each implemented criterion, pending owner verification and genuine remaining restrictions. Do not run checks or inflate deployment/phase acceptance.

Source ledger 2026-11-22: planned bounded BI code integrated into /bi; standalone source review findings fixed. Checkmarks mean source implementation/read-only review only, NOT executed tests/build/live acceptance. Owner-run acceptance remains open. Exact scope and review notes: docs/analytics/PHASE3_SOURCE_COMPLETION_FA.md. Phase4 experiment slice started separately; no further deployment or runtime check.
