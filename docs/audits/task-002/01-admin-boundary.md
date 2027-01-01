# TASK-002 / Batch 01 - Privileged client and owner boundary

Date: 2027-01-01. Status: static source review, NOT runtime certification.
Source commit: `da28fe8dffa489dd8d46340589dceefeadcee93b`.
Branch: `audit/nexus-002-tenant-isolation`. Do not merge without NEXUS-001 approval. PR #473 is outside this change.

## Method and coverage

Eight complete source files were read through the GitHub connector. Source line numbers below refer ONLY to the pinned source commit, not the documentation commits. Earlier work enumerated 14 methods in ten admin route files; that was a method inventory, not a completed authorization review. This batch adds full route-body review of three of those routes plus their common boundary. No previously completed substantive audit is being claimed or repeated.

Source prefix: `https://github.com/yigit32111/nexus/blob/da28fe8dffa489dd8d46340589dceefeadcee93b/`.

| File | Lines | Static evidence and remaining dependency |
| --- | --- | --- |
| `utils/supabase/admin.ts` | 1-10, 14-35 | `server-only`; server secret preferred, legacy service-role fallback; throws when URL/key missing; disables persistence, refresh and URL session detection. It has no authorization guard itself: callers must establish identity. `writeUsageLog` accepts a supplied user ID and writes usage/provider links with privileged credentials; all call sites still require review. |
| `lib/core/permissions.ts` | 1-17 | `server-only`; validates UUID format, normalizes case, matches server environment allowlist. `getCoreAdmin` calls `auth.getUser()` and rejects auth errors or a user not on the allowlist. Owner is the primary configured admin, not any additional admin. No user-editable metadata is used here. |
| `utils/supabase/server.ts` | 2-28 | Request-cookie client uses publishable/anon credentials, NOT the service key. Cookie writes may be unavailable in Server Components. Live expiry/revocation behavior is not established by source inspection. |
| `lib/providers/special-origin.ts` | 1-12 | Rejects missing/null origin and cross-site Fetch Metadata; accepts exact configured app/Render origin. With neither configured it falls back to request URL origin; deployment host trust needs validation, not an established exploit. |
| `app/api/admin/correlation-canary/route.ts` | 12-34 | Detailed matrix below. |
| `lib/chat/correlation-canary-check.ts` | 10-21 | Rechecks usage owner, provider, chat feature, explicit zero cost, free-model syntax and link operation ID before metadata lookup. Returns a fixed status, not raw usage or generation identifiers. |
| `app/api/admin/gift-pro/route.ts` | 9-30 | Detailed matrix below. |
| `app/api/admin/memory-readiness/route.ts` | 9-30 | Detailed matrix below. |

## Endpoint matrix (three methods)

| Method and endpoint | Authentication / role | Ownership / database access | Early exits and other controls | Unresolved proof |
| --- | --- | --- | --- | --- |
| POST `/api/admin/correlation-canary` (L12) | `getCoreAdmin` L13; owner and non-anonymous checks L14 | Admin client L22 only after guards. Usage query L24-27 pins `user_id=user.id`, free model, zero cost, 24-hour window and one-row limit. Link L30 is selected by the already-authorized usage ID. Helper rechecks owner/link association. | 401 identity, 503 disabled/config, 403 origin, 400 body/query/abort, 429 process-local limit. Missing usage returns `no_candidate`; DB/helper failures return bounded status/error; no mutation in route. | Provider lookup implementation and data authenticity downstream still need review. No provider requests were issued. |
| POST `/api/admin/gift-pro` (L9) | Admin helper then primary owner L10-11, before parsing or creating privileged client | Target comes from `parseGiftAction`; target-admin rejection L17. Owner ID comes from verified session, NOT request body. L21 invokes grant/revoke RPC with explicit owner and target. Cross-user operation is intentional owner administration, not ordinary tenant access. | Exact-origin check L12; 512-byte / 4-second JSON bound L13; invalid input and admin target rejected; gift flag only gates grant, so revoke remains available. RPC errors 503; non-true result 409; success returns action only. | Gift parser, grant/revoke function bodies and final SQL EXECUTE grants pending. The route alone does not prove ledger safety or target existence checks. |
| GET `/api/admin/memory-readiness` (L9) | Admin helper then primary owner L10-11 | Admin client L14. Read requests only `revision`, `limit(0)` L17-18. RPC L23 uses null user, negative revision, empty records. No user-supplied resource ID. | Process-local owner rate limit L12, request abort/timeouts, bounded error, private/no-store and same-origin response headers. | The source comment claiming the RPC rejects before DML is NOT accepted as proof. Inspect the installed migration function body and execute in an isolated DB before calling this side-effect-free. |

## Classification

- Confirmed source controls: server-only privileged credentials; server-verified admin/owner allowlist; explicit owner filter and linkage checks for canary.
- Confirmed exploitable vulnerability: none established in this batch. This is not a claim that the application is vulnerability-free.
- Open risks: privileged helper trusts all callers; fail-closed behavior depends on RPC definitions/privileges; missing explicit non-anonymous check in gift/readiness is defense-in-depth only (a verified allowlisted UUID is still required); origin fallback depends on deployment configuration. Do not weaken the existing guards.
- Rate limiting is process-local here; no distributed guarantee is inferred.

## Runtime evidence, recorded separately

The execution sandbox has Node `v22.16.0` and git. `git ls-remote https://github.com/yigit32111/nexus.git refs/heads/audit/nexus-002-tenant-isolation` failed with `Could not resolve host: github.com` (exit 128). `command -v docker supabase psql postgres` found none of these executables. No package installation, Supabase service, migration, account provisioning, HTTP authorization test, cross-account test or live query was executed in this batch. No production credentials were read.

Official reference checked: https://supabase.com/changelog.md and https://supabase.com/docs/guides/database/postgres/row-level-security.md. A privileged service-role client bypasses RLS, so route checks cannot be replaced by RLS assumptions. SQL review will also use https://www.postgresql.org/docs/current/sql-createpolicy.html: when applicable, omitted WITH CHECK inherits USING; absence of an explicit clause alone is NOT a vulnerability.

## Resume cursor

Batch 02: gift parser/feature helper, memory-readiness helper and supporting SQL definitions; remaining admin routes starting with `app/api/admin/openai-readiness/route.ts` were not included in the prior ten-route inventory. SQL migrations have NOT yet been fully audited. Check the newest batch/index before repeating work.
