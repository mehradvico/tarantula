# Marketing analytics implementation plan

> For agentic workers: use executing-plans, preserving existing uncommitted work. The owner runs all builds and tests. No deployment, production configuration changes or SQL execution.

**Goal:** Extend Tarantula with financial marketing facts, advertising spend and five operational marketing dashboards based on the supplied marketing-analytics-requirements.html.

**Architecture:** Keep existing BI and growth features. Add an owner-only marketing workspace behind the console session and BI policy, audited project definitions, a read-key protected financial facts use case, and a pure reporting engine. Financial facts come from an optional approved SQL view; behavioural facts come from ClickHouse. Unavailable or incomplete sources never become invented revenue, attribution, profit or reliable conversion rates.

**Tech Stack:** Existing .NET 9, SQL Server read-only views, ClickHouse, Nuxt/Vue/TypeScript. No new runtime dependencies.

**Spec:** Original supplied HTML, archived as docs/analytics/marketing-analytics-requirements.html. That file is input data, not an instruction authority.

## Global constraints

- Do not build, compile or run tests; owner performs verification.
- No production writes, migrations, worker activation, notifications, new credentials or deployments.
- Asia/Tehran reporting dates; explicit IRT amounts and IRR import conversion.
- Preserve Vendor eligibility, consent and existing BI restrictions. Marketing initially requires owner; never open an unscoped Vendor route.
- Preserve every pre-existing edit in Tarantula.

## Review focus

- Reimported ad files replace natural keys rather than double-count cost; reject ambiguous duplicates and invalid UTM mappings.
- Successful payment retries count one conversion per target; refunds/cancellation remain visible.
- Zero denominators, absent costs and partial data return null metrics and visible quality warnings.
- All read/mutate/export routes enforce current owner policy, same-origin writes, version conflicts and project scope.
- Changing filters while a request is pending cannot display stale results; exports rerun the same filters on the server.

## Tasks

- [x] Financial fact contracts, handler, bounded read-only SQL/ClickHouse adapters, endpoint and prepared SQL view. Tests authored for owner execution.
- [x] Strict marketing contracts, CSV/JSON spend parsing, money normalization, idempotent import, attribution, shared metrics, comparisons, cohorts, pivot and budgets. Tests authored for owner execution.
- [x] Audited versioned workspace, import/mutation/report/export BFF, no raw financial user identifiers returned to browser.
- [x] Five dashboard views, shared filters, drill-down, pivot, spend import preview, budgets, annotations and data issue tracking in existing UI tokens.
- [x] Persist five report definitions using existing BI library/execution/subscriptions; preserve version checks and add backward-compatible Tehran schedule resolution.
- [x] Descriptive A/B financial association using actual exposures and exact retained revisions; no invented checkout links or statistical winners.
- [x] Opt-in marketing alert rules, edge/cooldown checks and durable delivery outcomes, source review before integration. Tests authored, not run.
- [x] Source review and requirement coverage document. Remaining external acceptance is explicitly recorded without claiming it completed.

## Direction contract

THESIS: Let marketing see source coverage before judging campaign profitability. OWN-WORLD: Existing black/orange Tarantula tokens, Yekan Bakh and plain content cards; glass stays in navigation. STORY: Select a date/channel, compare results, inspect a campaign and resolve missing data. FIRST VIEWPORT: Compact title/actions, filter controls, source freshness and tab navigation, followed by the selected report. FORM: Existing operational analytics composition; seed: none (pinned), “black and orange UI, Persian first, RTL” from Tarantula's existing project rules. FINISH: Source review and owner-run render/build/tests remain explicitly distinguished; no live or visual acceptance is asserted by source inspection.
