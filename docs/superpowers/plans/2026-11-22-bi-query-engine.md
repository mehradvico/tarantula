# BI query engine implementation plan

> For agentic workers: use superpowers:executing-plans inline. One focused final review follows all tasks.

**Goal:** Continue Phase3 with a server-side aggregate query builder, bounded charts, and editable saved explorations while preserving existing saved views.
**Architecture:** A validated application query and source catalog authorize a project from its read key. Infrastructure builds only fixed SELECT expressions with bound values for ClickHouse events and two existing readonly Pastil views. The console BFF keeps the read key private and serves a bilingual explorer; definitions/revisions use the existing project-scoped file volume.
**Tech stack:** .NET9, existing ClickHouse.Client/SqlClient, Nuxt4/Vue3/TypeScript; no new packages.
**Spec:** docs/PRODUCT_SCOPE_FA.md and docs/analytics/PHASE3_FA.md.

## Constraints

- No release build/deploy. Test compilation and ephemeral isolated fixtures are authorized; bound memory/CPU and remove fixtures afterward.
- Preserve the dirty integration workspace and other tasks; no resets, main-branch commits or new worktree that loses uncommitted dependencies.
- Admin-only console, project isolation, readonly business configuration, active+approved+non-deleted Vendor views remain mandatory.
- Source whitelist: events, product_sales, service_bookings. No raw SQL, account identifiers, order/reserve IDs or credentials in results.
- 7/30/90 rolling days; Tehran date grouping; 0–2 dimensions;1–4 measures;0–5 filters;1–1000 rows plus one sentinel. Filter values are parameters.20-second queries,128MiB/one thread in ClickHouse; SQL timeout20s/MAXDOP1. Query endpoint concurrency2.
- Unknown or disconnected source returns an error, never fabricated zero. Distinct counts are computed from raw facts, never summed across groups.
- Existing saved report definitions remain valid. New explorations have explicit type, chart choice and up to20 configuration revisions (not a financial/security audit log).

## Review focus

- Same session ID across visitors, same visitor across days/pages, no-group totals.
- Duplicate services and reserve IDs across Vendor kinds; paid/cancelled/eligibility rules.
- Literal quotes, wildcards, Unicode and date boundaries in WHERE/HAVING parameters.
- Missing source, invalid field/measure/filter/sort, result truncation and query saturation.
- Old/new definition isolation, revisions, CSV formulas, bilingual UI and line-chart gaps.

## Tasks

- [x] Application catalog/rules/handler + API authentication/concurrency; tests first.
- [x] SQL plan builder + real ClickHouse/SQL fixtures and bounded capacity acceptance.
- [x] Console explorer/chart/definition revisions with legacy compatibility; behavioral and render tests.
- [x] Fresh review, complete regression checks, documentation and source/publication status.

Ruling: this iteration completes the aggregate-query slice of Phase3. Configurable connectors, raw SQL editor, dashboard composition, full RBAC and durable audit remain subsequent Phase3 work; do not claim whole-phase completion.

Owner update: continue through Phase5 autonomously; necessary API deployment authorized (2026-11-22). Release work is tracked separately from this completed source slice.
