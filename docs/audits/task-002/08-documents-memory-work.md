# TASK-002 / Batch 08 - Documents, memory, sharing, support and Work

Date: 2027-01-01. Source commit: `da28fe8dffa489dd8d46340589dceefeadcee93b`.
Eight complete source files: seven route files plus memory-http helper. No API/provider/database calls executed.

## Route method and authorization catalogue

| File under app/api | Explicit method / line | Identity / role | Ownership, database access and unresolved dependencies |
| --- | --- | --- | --- |
| `gems/docs/route.ts` | POST L12 | getUser error/user check L14-21 | Session/RLS client, not service role. Upload receives verified user.id. New chunk rows bind user_id=user.id L44-54. Client gem ID is a namespace selector; upload helper and effective gem ownership policy still need inspection. Does not read an existing tenant's document by ID. |
| same | DELETE L75 | getUser error/user L78-81; optional stale-account header L83-84 | Both deletion branches filter user_id=user.id. docId validated before escaped underscore LIKE prefix; gemId grammar bounded. Local Fetch Metadata check plus shared proxy browser-write policy. RLS client adds defense in depth; real A/B DELETE not run. |
| `gems/index/route.ts` | POST L24 | Flags/origin, then getUser error/missing/anonymous L30-32; owner/all-user/canary rollout L33; exact account header L34 | Persisted consent read through user's RLS client with owner filter L44-45. Service client L52; prepare/claim/status/write/finish RPC params all bind verified userId, gem scope and server token. Raw document load uses user RLS client with id+user_id+gem_id. Worker and effective RPC lease logic still pending full audit. |
| `memory/route.ts` | GET L22 | Injected getUser error check L10-13; helper rejects anonymous/disabled/mismatched account | Privileged read L15-16 selects revision/records with user_id=user.id. No request owner accepted. |
| same | POST L22 | Same + exact origin, bounded JSON and validated snapshot in helper | RPC L19 receives p_user=user.id, p_expected and p_records. Revision conflict returns 409; full migration reconciliation not yet complete. |
| `share/route.ts` | POST L9 | getUser error/user check L11-18 | Session/RLS insert L36-44 binds user_id to session; 128-bit random share identifier L27. Stores supplied content/messages, does not fetch a chat by caller-supplied ID. Public share-read page/RPC lies outside this POST and must be checked against initial RLS/grants before claiming link-only privacy. |
| `support/route.ts` | GET L8 | viewer L7 rejects getUser error/exception/missing user | Privileged query L11 filters user_id=user.id and limits 50. User cannot use the admin support route without separate admin allowlist. |
| same | POST L16 | viewer L17; exact origin L18; bounded JSON/parser L19-20 | Service RPC L22 binds p_user=user.id. Request ID is not an account credential. SQL must enforce account-bound idempotency and quotas; initial definition partially reviewed in Batch 02. |
| `work/jobs/route.ts` | GET L98 | getUser via account L17; Work entitlement L101; optional account header L102 | current L18-32 filters user_id throughout, including expiry updates. GET may checkpoint expiration, not strictly read-only. |
| same | POST L106 | Same identity, Work and optional stale-account header L108-110 | Cancel, update and insert bind uid; compare-and-set predicates include job identity/status/expiry. Worker dispatch update L40-42 and cancellation polling include uid, job ID, cursor and lease. Session is rechecked before stages. No stored cookie/provider credential. Work planner/checkpoint/response helpers remain downstream scope. |
| `workspace/pdf/route.ts` | POST L15 | getUser error/missing/anonymous L17-19, Work entitlement L20 | Processes caller-provided bytes, no tenant record selector. Per-account rate gate, bounded body, canonical base64 and PDF signature checks; no service-role call in route. Parser sandbox/resource safety is separate from account authorization. |

## Memory helper: complete review

`lib/workspace/memory-http.ts` L18-62: feature flag; server-verified non-anonymous account; owner/all-user/canary rollout; exact X-Nexus-Memory-Account stale-client guard; per-account rate gates; write origin validation; bounded/validated payload; timeout/abort handling. Only the verified account object reaches read/write dependencies. The header is explicitly not an authentication credential. Tests should prove rejected identities/header mismatches cause zero store callbacks and that body-supplied scope cannot change the callback identity.

## Classification

No cross-tenant exploit confirmed. Open boundaries: readGemUpload and document policies; knowledge worker/RPCs; public share-read surface; Work helper semantics and live lease behavior. Optional account headers in Work/doc deletion are stale-session defenses, not substitutes for authentication; their optionality alone does not prove IDOR.

No application code or migration changes. All findings here are source observations, not runtime PASS.

Cumulative fully read route bodies: **33/41**. Explicit exported methods: **53** (42 + 11). Complete SQL files: 10/14, unchanged. Entire dependency graph and service-role inventory remain partial.

Resume: image/assets/[id], image/edit, image/generate, image, models, research, status (seven routes), followed by the large chat route. Four migration files remain incomplete: initial tables/RLS, initial RPCs, BYOK and global cache. Offline Memory/Canvas helper tests are planned separately from unavailable Supabase A/B integration tests.
