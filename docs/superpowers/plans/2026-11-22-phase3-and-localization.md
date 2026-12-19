# Phase 3 and bilingual console implementation plan

> For agentic workers: execute inline with superpowers:executing-plans; a scoped final review follows implementation.

**Goal:** Start BI with a saved report view over the existing approved analytics datasets; first apply the owner's new Persian/English requirement to every Phase 1/2 interface.
**Architecture:** One validated browser language cookie and reactive locale state; source-key English catalog with explicit placeholders; server business values stay unchanged. BI reuses the protected BFF and approved data sources, persists only report definitions in the project-scoped data volume, and exports the currently displayed table with formula-safe CSV.
**Tech stack:** Nuxt4/Vue3/TypeScript, existing .NET9 APIs, existing readonly SQL views and ClickHouse.
**Spec:** docs/PRODUCT_SCOPE_FA.md and the owner's bilingual-settings request of2026-11-22.

## Constraints and rulings

- No release build/deploy; run bounded tests. Preserve the existing uncommitted workspace and other tasks; no branch reset, bulk cleanup or commit.
- Vendor reports keep active+approved+non-deleted filtering. No raw customer details, writable business connection, SQL editor or guessed financial totals.
- Persian remains default; English selects LTR, left sidebar, translated UI, western digits and Gregorian display dates. Reporting timezone stays Asia/Tehran.
- Phase2 financial acceptance needs a genuine linked purchase. Never manufacture one or relabel an unverified transaction as accepted.

## Tasks

- [x] Verify current Phase2 publication and data; first real linked purchase remains unverified at zero rows.
- [x] Added/tested reactive locale, cookie persistence, English catalog/settings and Phase1/2 coverage; review fixes applied.
- [x] Started Phase3 saved report view with approved datasets/columns/filter/sort, persistence and CSV; five local sources verified.
- [x] Ran24 console tests, strict shared-helper type checks and in-memory SFC compilation; fresh review fixed localization issues and path identity; source/publication status documented.

## Review focus

- Locale changes after initial render, including numbers/dates and search results.
- Text and dynamic placeholders on every Phase2 page; original business names remain data.
- Sidebar/rail/mobile sheet and segmented-control direction.
- Saved-report project isolation, endpoint whitelist, source truncation, missing source and CSV formula injection.
- No blanket claim of real purchase acceptance from zero-row or fixture evidence.

Ruling: this first BI slice reuses complete/bounded existing report rows; true SQL grouping, joins and connectors remain explicit Phase3 follow-up. This avoids inferring distinct totals from aggregate rows.
