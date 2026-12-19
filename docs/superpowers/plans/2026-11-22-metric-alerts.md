# Internal metric alerts

Owner authorization: continue through the roadmap without routine questions; deploy necessary services. Implement one real growth subsystem after Remote Config and diagnostics. No external messages/provider provisioning. Existing private report API and project scope remain authoritative.

## Design

Admin-only /growth/alerts defines a threshold on a saved exploration. Only reports with no dimensions, exactly one measure, no measure/HAVING filters, and one aggregate row are eligible. Zero is a real returned zero, never a failed source. A rule stores the report ID AND expected report version; editing/deleting the report pauses evaluation explicitly until the admin re-saves the rule. This prevents a changed definition silently sending a different alert.

At most20rules/project. Names1..60, finite threshold0..1e12, above/below operators, interval5/15/60min. Rules disabled by default. Results check using existing private BI gateway, at mostone evaluation at a time, abort20s, no overlapping scheduler tick or manual check. A single console process owns the existing atomic persistent /app/data files. Read/modify/write does not hold the file queue across a network request; apply only if the rule version and pinned report version still match. Failure records unavailable and last attempt, preserves last successful value, and never triggers/rearms.

An initially breaching successful observation creates one durable inbox entry. Remaining in breach is deduplicated; a successful normal observation rearms; next breach creates a new entry. Definition edits rearm explicitly. Inbox200entries/30days; no personal identities, raw query payload, read key, or customer messages. Resolve/read and delete-rule actions authenticated same-origin. Record report name/measure/value/threshold, rule ID/version and observation time. No email/push pretending to send.

Scheduler wakes every60s, only scans if rules exist, evaluates due enabled rules sequentially, unref timer and abort on Nitro shutdown. Manual check respects interval so it cannot spam queries, reports explicit skipped/no-rules/unavailable. Existing BI server2permit/20s limits remain.

## Files and verification

shared/growth/alerts.ts pure validation, eligibility and state transitions; server/utils/metricAlerts.ts project persistence/check orchestration; server/plugins/metric-alerts.ts singleton scheduler; server/api/growth/alerts CRUD/check/ack; app/pages/growth-alerts.vue compact bilingual builder and inbox; runtimeConfig/compose, menu/translations/docs.

- [x] Red/green tests: validation and report/HAVING restrictions, dedup/rearm/source failure, report edits and concurrent rule edits, due intervals and bounded timeout, project isolation/storage recovery.
- [x] Scheduler teardown and real Vue English/Persian form/inbox interactions; source unavailable and empty result explicit.
- [x] Focused review, regressions, console publication; no production rules automatically enabled and no synthetic alerts created.

Remaining advancedBI/A-B/messages/push and non-observability platform services stay open. This is not full-phase completion.
