# TASK-002 / Batch 04 - Complete admin route-body inventory

Date: 2027-01-01. Source SHA: `da28fe8dffa489dd8d46340589dceefeadcee93b`.
Seven complete route files reviewed in this batch; all paths below start with `app/api/admin/`. The prior method-only inventory was reused; body review is new. Static evidence, not runtime PASS.

| File and explicit method/line | Authentication and role | Ownership and database boundary | Request controls / downstream limit |
| --- | --- | --- | --- |
| `commercial-readiness/route.ts` GET L6 | getCoreAdmin + primary owner L7-8 | Calls commercialReadiness(user.id) L9, no caller-supplied account | Private/no-store and bounded error. Readiness helper not fully reviewed; no live probe run. |
| `developer-access/route.ts` GET L11 | owner() L10,12 verifies admin then primary owner | developerAccessStatus(id) L13 is bound to verified owner's ID | Reports OAuth configured boolean and grant status. Store/auth configuration helpers pending. |
| `developer-access/route.ts` POST L15 | owner() L16 | changeDeveloperAccess(id, p.value.enabled) L23; account ID is never taken from request | Exact Origin L17, 512-byte/4s JSON L18, parsed grant L20, enabling requires OAuth config L21. Grant parser/store require review, including duration semantics. |
| `haiku-benchmark/route.ts` GET L10 | owner() L9,11 | paidBenchmarkStatus(id) L13, verified owner only | Disabled returns configured=false. Server benchmark helper and SQL grants still need review. |
| `haiku-benchmark/route.ts` POST L15 | owner() L16 | All revoke/preflight/open/run calls use verified id L21-31 | Exact Origin L17; bounded JSON L18; fixed action/key count/case checks. Revoke remains available when feature disabled, after owner/origin validation. No arbitrary prompt/account from request. |
| `image-assets/route.ts` GET L13 | admin + primary owner L14-15 | ownerImageInventory(user.id) L18 | Read limiter L16; private/no-store. Inventory helper requires downstream owner predicate review. |
| `image-assets/route.ts` POST L22 | admin + primary owner L23-24 | removeOwnerImage(user.id,id) L33; parsed asset ID is paired with verified account | Origin L25; deletion flag L26; bounded JSON L27; ID parser/abort L29-30; write/work gates L31-32. Actual storage ownership checks remain in helper, not established by argument naming. |
| `image-lifecycle-probe/route.ts` POST L10 | admin + primary owner L11-12 | probeImageLifecycle(user.id) L16 | Exact Origin L13, abort L14, rate/work gates L15-16. Probe may create/delete synthetic resources; was NOT called. |
| `image-storage-probe/route.ts` POST L10 | admin + primary owner L11-12 | probePrivateImageStorage(user.id) L15 | Exact Origin L13; rate/work gates L14-15. No inference that this is read-only; was NOT called. |
| `model-benchmark/route.ts` GET L14 | owner() L13,15 | In-process retrieval metrics + fixed cases L16; no DB call in body | Does not accept arbitrary model; output helper payload not yet audited. |
| `model-benchmark/route.ts` POST L18 | owner() L19 | Calls actual chat POST L31; owner cannot supply another account ID | Exact Origin L20, bounded JSON L21, only auto/fixed case L24-26. Chat authorization/quotas are downstream and NOT proven by a comment. Next request context cookie propagation needs integration testing; no conclusion from the constructed request alone. |

## Admin coverage and roles

All **16/16 admin route bodies** have now been read. **21 explicit HTTP exports** catalogued: Batch 01 (3), Batch 03 (7), Batch 04 (11). Full downstream call-graph/RPC verification remains partial; this is not completion of TASK-002.

All 21 exports have a visible server-side identity/role guard, directly or through the reviewed reconciliation factory. 19 require the primary owner; the two support methods intentionally accept any configured core admin. Those role semantics must be reviewed by NEXUS-001 before changing them.

No route in this batch directly creates an admin client. Privileged access is delegated to named helpers and cannot be counted as fully audited until those helpers are reviewed. No authorization weakness was proven in this batch. No code or existing security controls changed.

## Remaining audit / resume cursor

Next batch: special unauthenticated/protocol boundaries: `app/api/mcp/route.ts`, `app/api/developer-mcp/route.ts`, `app/api/billing/webhook/route.ts`, `app/api/python-sandbox/route.ts` plus their directly imported auth/signature helpers (5-8 files per batch).

Remaining route bodies: 25/41 non-admin routes. Completed migrations: 2/14, initial RPC migration partial. Real A/B accounts, RLS enforcement, invalid/expired HTTP sessions: NOT RUN. The local sandbox has no Docker/Supabase/PostgreSQL executables and the source clone failed DNS resolution; do not use production as a fallback.
