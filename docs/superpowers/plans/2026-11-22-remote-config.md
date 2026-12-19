# Remote Config implementation plan

> For agentic workers: use superpowers:executing-plans inline; owner opted out of approval/questions. One scoped code review after the complete subsystem, not per file.

**Goal:** Deliver the first growth service: typed, versioned, targeted Remote Config with publish/rollback, an admin console and a consent-aware web SDK cache.
**Architecture:** The existing Nuxt control plane owns project-scoped durable configuration on its persistent volume. Admin-only /api/growth/config paths manage drafts/publication. A separate GET /client/config validates the configured project's public write key and Origin and returns only the published public configuration. Shared pure TypeScript defines validation/evaluation and is bundled into the existing web SDK; no new database, dependency, provider or API credential is needed.
**Tech stack:** Existing Nuxt4/Vue3/Node24 and SDK TypeScript/esbuild/Vitest. No arbitrary code/HTML or external delivery.
**Spec:** docs/PRODUCT_SCOPE_FA.md F14; autonomous roadmap. This does not complete all Phase4 push/experimentation/messages, or remaining Phase3 connector/SQL/RBAC requirements.

## Global constraints and ruling

- Ruling: after delivering the BI query/dashboard slice, advance the independent growth foundation while the remaining advanced BI infrastructure remains explicitly open. The owner requested progress through the final phase. Do not mark BI complete just to change phase numbers; the ledger retains its missing acceptance.
- No production flag is enabled automatically. User-created published values are public client configuration, never credentials or authorization decisions. Private drafts/history require the existing admin gate and same-origin writes.
- Single configured console project/write-key pair; never accept a client-selected project or read key. Public Origin allow list defaults to Pastil app/site and explicitly configured dev origins; Origin is defense-in-depth, public keys are not secrets.
- Config <=100 flags, primitive boolean/string/finite number, keys<=64, strings<=1000, numeric absolute<=1e12; conditions countries/languages/appVersions each<=10; rollout integer0..100; stable bounded salt.
- Publish and rollback immutable snapshots, last20 published snapshots, optimistic version409; atomic queued file writes, max1 state/project. Single-process file-store limit remains documented.
- SDK makes no config network/storage/assignment under consent none; anonymous only memory/defaults, analytics/full may persist the nonsecret cache. Withdrawal/reset/shutdown cancel work and clear cache/assignment. Never attach personal data.
- Flags outside target/rollout or of the wrong primitive type use the caller's default. Rollout is deterministic for project+flag+salt+anonymous subject. No authorization/security capability depends on it.
- Fetch minimum60s, one in-flight request,5s timeout, offline cache<=24h. Failed fetch must not overwrite a valid cache or invent a successful fetch.

## Files and interfaces

- shared/growth/config.ts: GrowthFlag, GrowthSpec, PublishedConfig, parseGrowthSpec, parsePublishedConfig, evaluateFlag(snapshot,key,fallback,context,subject). Context {country?,language?,appVersion?}; FNV1a32 deterministic public cohort bucket, not a security hash.
- server/utils/growthConfig.ts: getGrowthConfig(event), saveGrowthDraft(event,spec,expectedVersion), publishGrowthConfig(event,expectedVersion), rollbackGrowthConfig(event,publishedVersion,expectedVersion), publishedGrowthConfig(event). runtimeConfig.growthFile.
- server/api/growth/config/{index.get,index.put,publish.post,rollback.post}.ts: admin/same-origin/no-store, version handling.
- server/routes/client/config.get.ts + server/utils/publicConfig.ts: public-key timing-safe match and Origin allow list, published-only response, cache-control max-age60/VaryOrigin. JSON contains no draft/history/private state.
- app/pages/growth-config.vue: compact bilingual typed flag/condition/rollout editor, draft/save/publish/history/rollback and explicit public-value label; accessible states.
- sdk/web/src/remote-config.ts: RemoteConfigClient(deps), fetch(), value(key,default,context?), clear()/shutdown(); injected fetch/clock/store/consent/subject for tests.
- sdk/web/src/{client,index,types}.ts: stable consent-gated assignment subject and SDK fetchConfig/getValue methods, optional request config context; resets revoke cache.
- nuxt.config.ts/compose/menu/translations/docs: persistent filename, allowed origins, navigation, publication status.

## Tasks

- [x] Red pure tests: primitive/bounds/Unicode/prototype keys, condition matching, deterministic rollout, wrong-type/default/unknown flag.
- [x] Implement shared parser/evaluator; green tests and strict typecheck.
- [x] Red persistence/public tests: draft hidden before publish, immutable20history, rollback,409/project isolation, wrong write key/Origin never exports private data.
- [x] Implement project-scoped storage/admin/public handlers; green tests.
- [x] Red SDK tests: consent none no fetch/store, stable allocation after reload, offline/cache TTL, failed fetch preserves cache, concurrent fetch dedupe, timeout/unsubscribe/reset no stale state.
- [x] Implement SDK integration and safe defaults; run SDK regression and bundle only after tests.
- [x] Actual bilingual Vue admin interaction tests, implement editor, translations and docs.
- [ ] Publish the reviewed ready panel/SDK sequentially and verify public shapes without creating live behavior flags. Review/regression complete:52console/38SDK tests pass.

## Review focus

- Prototype IDs and malformed primitive values must never access inherited keys or grow memory.
- Unpublished/foreign/private configs must never escape public endpoint.
- Consent withdrawal and a late fetch must not restore persistent state or assignments.
- Editing a salt or rollout deliberately changes cohorts; UI must not imply it is a security decision or a stable A/B trial.
- Rollback copies a prior published snapshot into a new version, never mutates old history.
