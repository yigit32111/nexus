# TASK-002 / Batch 07 - Account API boundaries

Date: 2027-01-01. Reviewed source SHA: `da28fe8dffa489dd8d46340589dceefeadcee93b`.
Resume checkpoint found on branch: `d8a7da019023cc82b09e3a20c3fd539be624b2c7` (Batches 01-06 already saved). Those completed reviews were not repeated.
Eight full files read: six routes and two delegated handlers. Source-only conclusions; no database or provider calls.

## Explicit method catalogue

| File under app/api | Method / declaration line | Authentication / role | Ownership and privileged access |
| --- | --- | --- | --- |
| `artifacts/route.ts` | POST L13 | getUser checks error/user L15, Work entitlement L16 | Generates only caller-provided text, no persisted resource selector. reserveRequest(user.id) L27 binds quota to verified identity. Format/size checks precede generation. Imported renderers and Work/budget helpers remain downstream scope. |
| `billing/checkout/route.ts` | POST L9 | Exact origin L10-11; getUser error/user L12-13; sandbox checkout additionally owner-only L15-17 | Admin client L33; subscriptions filtered by user.id L34. Portal ID derives from this owned result, not caller input. Checkout lock and cleanup bind user.id/token; signed checkout proof includes verified account. Provider/ledger helper internals still pending. |
| `byok/[...path]/route.ts` | GET L3 | Delegated verified-user + account header, see below | Read routes are caller-scoped except owner-only admin aggregates. |
| same | POST L3 | Same auth; exact origin for writes | Connect/rotate/test/refresh uses verified uid and an owned connection. |
| same | PATCH L3 | Same auth/origin | Connection update binds user_id, id and revision. |
| same | DELETE L3 | Same auth/origin | Connection deletion explicitly filters user_id AND id, before feature policy checks, so revocation remains possible when disabled. |
| same | PUT L3 | Same auth/origin; admin policy additionally primary-owner-only | Budget/preferences bind uid; admin RPC actor is uid from session. |
| `cache/route.ts` | GET L230 | getUser, rejects missing/anonymous user; primary owner AND matching X-Nexus-Chat-Account required for non-vote actions (L19-44) | Global cache inspection is deliberately owner-only. Privileged client is constructed after guard. Global public-fact data, not tenant chat history. |
| same | POST L233 | Same identity plus exact configured origin | Non-vote actions require owner/header. Vote requires enabled feature, integer version and receipt(user.id,id,version), then passes verified uid to RPC. Receipt cryptography and effective cache SQL remain pending. |
| `canvas/cloud/route.ts` | GET L22 (destructure L8) | getUser error check + Work access L11-14; delegated handler rejects anonymous, disabled rollout and mismatched account header | Privileged read L16 filters user_id=account.id; selects only revision/doc. |
| same | POST L22 | Same identity + exact origin in helper | Service RPC L19 sets p_user=account.id, never body owner. Revision conflict checked by helper; final SQL body review still needed. |
| `chat/turns/route.ts` | GET L95 | account() L24 verifies getUser/error; matchesChatOwner L98 | snapshot L32 onward filters both turn owner and chat owner; expired turn checkpoint carries uid. GET can perform an expiry checkpoint, so it is not strictly read-only. |
| same | POST L101 | Verified uid + header/preference owner matching; Work entitlement for Work payloads | Cancel and begin RPCs receive uid, not caller account. Snapshot, active-turn lookup and chat reads have explicit owner filters. Background execute rechecks session uid and owned unexpired running turn before chatPost. SQL effective begin/checkpoint noted in Batch 06; helper ownership semantics still need tests. |

## Delegated BYOK paths and controls

`lib/ai/byok/api.ts` read completely. L34-47 validates getUser, non-anonymous identity, exact account header, per-user gate, write origin, path allowlist and primary-owner admin role before database access. All direct connection update/delete/error-status queries include user_id=uid. Selection via rows.find depends on `connections(db,uid)` actually filtering the owner; that store helper remains explicitly unverified. Encryption, credential lookup and provider adapter are also pending.

Concrete accepted resource/method forms (as distinct from five route exports):

| Path below /api/byok | Methods |
| --- | --- |
| providers | GET |
| connections | GET, POST |
| connections/:uuid | PATCH, DELETE |
| connections/:uuid/rotate | POST |
| connections/:uuid/test | POST |
| connections/:uuid/refresh | POST |
| models | GET |
| usage | GET |
| budget | GET, PUT |
| preferences | GET, PUT |
| admin | GET, PUT (owner only) |

These are 16 method/path forms. Unsupported method combinations return 404/405 or validation errors, not additional authorized operations. User-supplied connection UUIDs are resolved against the account's connection rows. `nexus_byok_summary` receives null only on the guarded owner-admin path; ordinary usage passes uid.

## Delegated Canvas controls

`lib/workspace/canvas-cloud-http.ts` read completely: authorize L18-27 rejects feature-off, rejected/missing/anonymous identity, rollout exclusion and account mismatch before read/write dependencies. GET L28-40 limits reads, bounds timeout and validates returned snapshots. POST L41-56 checks exact origin, write limit, bounded JSON, snapshot validity and revision outcome. No dependency callback should run on failed identity/header checks; this is suitable for offline dependency-injected regression tests, not proof of deployed RLS.

## Classification and coverage

No cross-account exploit confirmed in these files. Explicit remaining trust boundaries: BYOK store/credential helpers; cache receipt; Work entitlement; billing provider callbacks; full initial RPC definitions. Cache getUser currently checks user/anonymous but does not separately inspect error; SDK normally couples auth errors with no user. Record as fail-closed hardening/test candidate, not a demonstrated bypass.

Cumulative route-body coverage: **26/41**. Explicit HTTP exports catalogued: **42** (29 prior + 13 here); BYOK's 16 concrete method/path forms are separately listed above and must not be double-counted as exports. Migration coverage unchanged: 10 complete, 1 partial, 3 unread.

## Runtime availability (actual probes this turn)

Node v22.16.0 and git present. docker, supabase, psql, postgres are absent from PATH. Bounded `git ls-remote` failed with DNS resolution error (exit 128). No production credentials inspected. No install, DB provisioning, SQL execution, real session expiry, cross-account HTTP/DB CRUD or provider request occurred. Offline helper tests remain separate work.

Resume: seven remaining account routes - gems/docs, gems/index, memory, share, support, work/jobs, workspace/pdf. Then image routes, models, research, status and the large chat route. Keep initial table/RPC, BYOK and global-cache SQL as open items until fully read.
