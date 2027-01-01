# TASK-002 / Batch 13 - SQL source catalogue completion

Date: 2027-01-01. Pinned source SHA: `da28fe8dffa489dd8d46340589dceefeadcee93b`.
Six distinct files reviewed: the four previously incomplete migrations, public share page, and billing server helper. Long initial migrations were read in numbered ranges; truncated constraint output was completed with the 350-425 range. Earlier partial RPC observations were reconciled into this full-file review, not counted twice.

## Four migration reviews

### 20261208153332_nexus_fresh_tables_rls_and_private_bucket.sql (complete, L1-564)

- L3-272: each created application table enables RLS and revokes existing PUBLIC/anon/authenticated/service_role table privileges before selective grants. No new view or SECURITY DEFINER function in this file.
- L273-415: ownership-bearing keys/FKs and bounded data constraints. L388 binds chat project_id AND user_id to the same project owner; changing project ID alone cannot legitimately point a chat at another owner's project. Vector/doc/job FKs are not all composite owner constraints, so their service-only RPC joins remain important.
- L434-549: billing, credits, gifts, snapshots, developer grants, provider links and support are service-only. Authenticated users receive only the needed direct privileges on chats, Gem docs, projects, shares, own usage reads and settings. Sensitive Gem content/settings have limited service-role column grants in the initial schema; later chat server permissions expand only documented access.
- L550-562: chat SELECT/INSERT/UPDATE/DELETE policies compare `(select auth.uid())=user_id`; UPDATE has USING and WITH CHECK. Gem documents/projects use equivalent ALL policies. Shares have own SELECT/INSERT/DELETE only. Usage logs have own SELECT; settings have own SELECT/INSERT/UPDATE. No anonymous share-table read grant or broad `USING(true)` data policy is present here.
- L564: inserts `nexus-private-images` as private with JPEG/size limits. **Configuration-drift risk:** `ON CONFLICT(id) DO NOTHING` does not repair an already-existing public or differently configured bucket. This is a source-confirmed limitation, not evidence that the deployed bucket is public. Actual bucket privacy and storage policies must be tested in the isolated environment; no live bucket was inspected.

### 20261208153430_nexus_fresh_rpc_functions.sql (complete, L1-EOF)

Read ranges: 1-170, 171-340, 341-510, 511-680, 681-850, 851-EOF.

| Function family / source range | Privilege and isolation findings |
| --- | --- |
| admin counts L3-18 | SECURITY DEFINER with empty search_path, EXECUTE revoked from PUBLIC/anon/authenticated and granted only service_role. Global aggregates are intended admin data. |
| benchmark L19-80 | Service-only routines bind owner, request, case, expiry and limits; settlement reselects matching owner/request. |
| billing L81-228 | Service-only functions. Balance/reservations bind explicit p_user; settlement derives owner from trusted stored hold/request ID. These functions do NOT authenticate p_user themselves: never expose them to browser roles. Initial grant implementation is superseded by the already-reviewed 20261226195357 ownership migration; later 20261227150405 replaces balance/reserve. |
| Canvas L229-275 | Service-only write, empty search_path, bounded exact payload, account+expected-revision compare-and-set. Null account/invalid revision rejected before writes. |
| developer lease and core/credit L276-427 | Service-only lease and quota functions bind configured owner/user/request and locked records. Owner-chat path additionally checks nexus_admin_model_access. Credit settle binds p_user and request before updating wallet. |
| gift L442-532 | Service-only; explicit owner/target parameters, enum and FK checks, account-bound grants/holds. Primary-owner authority is enforced by the authenticated route, not by these parameters alone. |
| image storage L533-648 | Service-only; account-level lock and owner filters for reserve/commit/release/delete/inventory. Reference inventory reads only p_user chats; incomplete inventory prevents unsafe deletion. |
| knowledge/vector L649-797 | Service-only; owner/Gem/document joins, source hash, saved consent, claim token, and bounded batch guards. Upserts retain owner/Gem matches. Match/status queries join document and vector ownership, not doc ID alone. |
| memory L798-835 | Service-only, bounded records and account/revision CAS. Null p_user/negative p_expected probe exits before DML, supporting the earlier readiness source finding. |
| health/quota/support L836-EOF | Service-only health/quota/support mutation routines. Support-create idempotency includes user_id+request_id; support-update intentionally targets an arbitrary ticket only behind admin authority. Initial authenticated presence function is SECURITY DEFINER but takes no owner parameter and uses auth.uid(); later 20261226203856 replaces it with the private-helper/public-invoker design reviewed in Batch 06. |

Every routine in this file has adjacent EXECUTE revocation. The ordinary service-only routines are invoker functions unless explicitly marked DEFINER. Empty or fixed search paths are set, but deployed schema CREATE grants and function owners remain an integration/configuration check. `check_function_bodies=off` means source presence alone is not proof that all functions execute successfully after a fresh install.

### 20261229114054_nexus_byok.sql (complete)

- L2-49: connections, encrypted credential envelopes, usage, flags and audit tables; all enable RLS, revoke browser/PUBLIC table access and grant service_role access. Preferences later uses the same pattern. No browser credential-read policy.
- L51-108: connect/rotate is SECURITY INVOKER with empty search_path; update branch binds id/user/provider/revision before replacing credential. Reserve locks account, selects owned enabled connection with matching revision/model, aggregates same account/provider spend, and prevents duplicate account/request. Account ownership is checked before the later id-only last_used_at update under the lock.
- L109-137: account preferences service-only; summary accepts `p_user=NULL` intentionally for owner-admin aggregates. Normal API passes verified uid; only owner-admin API passes null. EXECUTE denied to PUBLIC/anon/authenticated, granted service_role. No SECURITY DEFINER functions in this migration.
- Existing constraints do not make a service-role caller trustworthy: API/store ownership and crypto binding remain essential (Batch 12).

### 20261229114104_nexus_global_cache.sql (complete)

- L7-49: shared public-fact cache, versions, feedback and aggregate metrics; no raw conversation owner store. Table RLS and browser/PUBLIC revocations applied in the closing DO block; service-only mutations.
- L58-68: `nexus_cache_vote` is SECURITY DEFINER with fixed pg_catalog/public search_path; subsequent EXECUTE revocation prevents anon/authenticated callers from directly choosing another voter UUID. API receipt and verified uid are therefore required controls, not optional enhancements.
- Revision trigger records previous version; nearest/head functions restrict verified unexpired entries. Category-disable locks and compares expected version map. All exposed cache routines are service-only; no blanket public execution grant.
- Shared-cache eligibility and signed vote receipts in application helpers are still a separate pending end-to-end path. RLS on a deliberately shared cache does not itself prove no private prompt can enter it.

## Two adjacent source surfaces

`app/share/[id]/page.tsx` L16-24: intentionally public bearer-link read using a privileged client. Validates a legacy 14-hex or new 32-hex identifier and selects only display fields by exact ID; it does not enumerate all shares or expose user_id. `POST /api/share` creates new 32-hex random IDs and binds owner; direct authenticated table reads remain owner-only through RLS. The server page therefore intentionally bypasses tenant ownership for explicitly shared content. Links are not an account credential; possession authorizes viewing. Legacy ID entropy, revocation/expiry expectations and UI consent are policy follow-ups, not a demonstrated cross-account exploit. Canvas iframe has empty sandbox/no-referrer; RichText/preview sanitization is not fully certified by this read.

`lib/billing/server.ts` L38-103: readBalance passes verified caller ID as p_user; billing mode fails closed on mismatch; admin access uses server allowlist and matching database grant (verified primary-owner shortcut is explicit). createRequestBillingReader creates fresh closure-local mode/limits readers for each request; no module-global wallet cache here. Signature comparison is HMAC-SHA256 plus fixed-length timingSafeEqual. Provider event ownership/idempotency and every ledger caller still need separate tests.

## Effective-state reconciliation and limits

All **14/14 migration files have now been read at source level**. Completed files in Batches 02/06 were not re-audited: work jobs/dispatch, resumable turns/server permissions, billing owner FK, later chat capacity/private presence, free-extra/monthly balance, admin operations, retention triggers, and vector preparation. Later definitions supersede initial billing grant/balance/reserve and presence functions. No new view was identified in these four files.

This is NOT a successful migration execution or an attestation of deployed grants/RLS. Existing default privileges, applied migration order, function ownership, storage policies, schema exposure and two-account SQL behavior remain unverified. The local package index also reports no installed/candidate PostgreSQL package; no PostgreSQL binaries found in standard locations. No production DB is a fallback.

Confirmed exploitable tenant vulnerability: none established. Potential risks tracked separately: bucket configuration drift; shared-cache admission/receipt chain; service-role caller completeness; public-share policy; real session revocation and auth/storage integration. No migration or app-code changes made.

Resume: compile a single review index and submit a draft PR with explicit remaining gates. Continue global service-role call-site completeness and unreviewed cache/personal-inference/ledger paths separately; do not re-read completed routes or SQL merely to increase counts.
