# TASK-002 / Batch 10 - Chat dispatcher and seven pipeline stages

Date: 2027-01-01. Source SHA: `da28fe8dffa489dd8d46340589dceefeadcee93b`.
Eight distinct source files fully read. Long files read in overlapping numbered ranges to recover truncated output. No provider, account, cache or DB operations performed.

## Last route

`app/api/chat/route.ts`: POST L15. The file is a small dispatcher (not the large monolithic route anticipated in earlier resume notes). It calls validateChatRequest before planning, context, model access, routing, inference and response. Any Response result exits the pipeline. Bounded errors do not disclose request content; logs include generated request ID/stage/duration/error category.

## Stage review

| File | Source anchors | Identity / tenant boundary and remaining dependency |
| --- | --- | --- |
| `lib/chat/server/validation.ts` | L30-37; L45-61; L75-97 | getUser checks error/user before processing; header and preferences ownership matching; per-user request rate. Work entitlement precedes Work payload processing. BYOK early return passes verified user.id and rejects anonymous identity. Memory/settings helper receives verified user and session client. Global cache shortcut follows auth and restricted flag, but its engine eligibility remains a separate dependency. Project/chat IDs are syntax-parsed here; ownership must be checked downstream. |
| `lib/chat/server/planning.ts` | L31 onward; private planner key and quota/log paths in middle; L160-212 final decisions | Uses validated input.user. Owner-only private joke; local public responses after auth. Planner cache key includes user.id. Quota and usage writes bind user.id. Image handoff does not invoke image provider and preserves separate image-route guards. Public research/private-project filtering present. Cache implementation and quota helpers not fully audited. |
| `lib/chat/server/context.ts` | L29-55; L64; L82-99 | loadChatContext receives verified userId plus requested gem/project/chat selectors, using session client. Missing/inaccessible project fails 403 (deadline 503). Persistent knowledge receives userId/gemId. Cloud-memory gate checks verified non-anonymous user, rollout and matching memory-account preference; private project/Gem/research modes exclude recall as configured. Actual DB predicates in context-loader, memory-service and persistent-knowledge remain follow-up. |
| `lib/chat/server/access.ts` | L19-36; L39-60; L66-82 | Server admin allowlist; billing/gift/remaining reads use verified user.id. Saved spending preference is fetched with user_id filter rather than trusting request preference alone. Paid model must appear in verified catalogue/entitlement with bounded remaining budget. Completion ledger receives userId and server-generated requestId. Privileged remaining RPC L36 is explicitly account-bound, but grants/ledger helpers still need full reconciliation. |
| `lib/chat/server/routing.ts` | L38-45; L55-102; L151-194 | All search quota/reserve callbacks and gatherEvidence userId bind authenticated user. Shared evidence path requires opt-in/public stable question/no private context and passes user.id. Model route flags retain paid/free eligibility and budget; code execution returns failure rather than executing caller code server-side. Cache/search internals and URL transport are not certified by this file. |
| `lib/chat/server/inference.ts` | L31-96; L141-152 | Dispatch rechecks route eligibility, zero-price ceiling for free usage, reserve bound, successful reservation and cancellation. Private response key includes user.id; shared cache additionally narrows to public isolated definitions. Cache hits still reserve user quota. No body-supplied owner reaches reservation. Key derivation and shared-envelope behavior need direct helper tests. |
| `lib/chat/server/response.ts` | L22 onward; L99-140 and L141-196 | Cache writes only for cacheable outcome; usage calls persistChatUsage(input,...), retaining validated identity. Streaming cancellation does not skip charged settlement; no independent caller resource selector here. persistence/stream-finalization/ledger helper internals remain open. |

## Coverage, deliberately separated

- **41/41 route bodies read; 61 explicit HTTP exports catalogued.** This includes re-exports and factory-generated handlers, and excludes Next.js implicit HEAD/OPTIONS. BYOK concrete subpaths are separately catalogued in Batch 07.
- This is NOT 100% endpoint authorization certification. The direct route bodies and the listed pipeline stages are reviewed; unreviewed delegated helpers, live schema/RLS, storage and runtime behavior remain.
- Fully reviewed SQL migration files remain 10/14; initial RPC partial plus initial tables, BYOK and cache incomplete.
- No confirmed exploitable cross-tenant vulnerability. No application code changed or production queried.

Runtime tests: no HTTP/DB/provider integration tests executed by this batch. Source controls do not count as PASS.

Resume: offline account-bound HTTP/helper regression tests, then unfinished SQL and critical helper closure (context-loader, memory-service, BYOK store, image-read-flow, billing/ledger and shared-cache engines). Record static catalogue completion independently from downstream and runtime acceptance.
