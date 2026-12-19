# Phase5 first slice: app identity

> Execute inline with executing-plans. Owner requests START Phase5, code only: no build/compiler/restore/install/test/browser/deploy/database execution. Preserve existing dirty work and localhost. One read-only final source review only; no parallel implementers.

Goal: independent app-user authentication foundation with standard ASP.NET Core Identity, dedicated SQL storage, admin management, a compact FA/EN console and independent web SDK.

Spec: docs/PRODUCT_SCOPE_FA.md F01 and autonomous-roadmap Phase5. This slice is not completion of F01 or Phase5. No document/realtime/storage/functions/hosting service is implied.

Design decision: use framework Identity/EF Core SQLServer rather than introducing a bespoke password/token protocol. Add source references matching net9.0 (no restore). Authentication is disabled by default. Enabling requires a dedicated database, separate private app-admin key, explicit project and persistent DataProtection keys. No fallback to Pastil operational or readonly connection. No automatic migration/EnsureCreated or production account creation. This first slice serves ONE explicitly configured project per deployment; other project keys are rejected.

Public namespace /v1/app/auth: standard login/refresh/manage/info/manage/2fa plus own me/logout. Origin + public-project-key gate on every route, bounded input and rate/concurrency limits. Access is cookie-based by default, SameSite Strict/secure/path-specific; native bearer mode is explicitly supported by the SDK in memory only. Claims include app project and active-user security stamp; disabled/unconfirmed users rejected. Existing Pastil admin cookie/read keys never authorize app identity operations. Registration, email recovery/confirmation and email changes remain explicitly unavailable until an actual mail provider is implemented; do not fake successful delivery.

Admin namespace /v1/app/admin: separate constant-time private key gate; status/schema readiness, project-scoped paginated users, create, explicit out-of-band email confirmation, disable/enable, revoke all sessions and password replacement. ConcurrencyStamp required on existing-user mutation; transaction + bounded metadata audit, no credentials/tokens/SecurityStamp in GET or audit (ConcurrencyStamp is the optimistic-write version). Owner BFF /api/platform/auth forwards only server-side admin key and configured project. UI at /platform/auth; a disconnected store is unavailable, not zero users.

Web SDK: standalone createAppAuthClient, no automatic analytics identify/track, browser cookie mode with credentials/include + strict allowed origins, optional bearer mode only in memory. Login, me, refresh, password update, TOTP setup/confirmation/recovery-code management, logout/revoke. No polling or plaintext persistent token store. Typed unavailable/2FA errors and late-response cancellation.

- [x] Add isolated Identity model/context/SQL schema source, DI/config guards, active-user policy and routes; dedicated DB/key storage only, no DB commands executed.
- [x] Add private BFF and compact bilingual admin screen, user/page/status/error/conflict states and metadata audit.
- [x] Add standalone SDK auth client and source regression scenarios, no execution.
- [x] Read-only review/fixes, update Phase5 status and owner-run prerequisites. Keep remaining Phase5 services and actual acceptance open.

Review focus: project/cookie/bearer crossover, API-key role confusion, disabled-user/stamp revocation on access AND refresh, unconfigured transport/store showing false success, lost updates, leaked credentials or temporary passwords, same-origin/cross-site writes and refresh races. Framework refresh tokens are not claimed to provide custom replay-family detection. DB migrations/schema install, email providers, external OAuth, full recovery lifecycle, native SDKs, service quotas/HA/backup remain future work.

Source review completed: split invalid C# var declarators, prepared app-owned persistent key directory in image source, and added explicit SDK MFA reauthentication result/workflow. No build/compiler/test/runtime/deploy/SQL execution. These checkboxes record source work only; acceptance remains open.
