# TASK-002 / Batch 03 - Remaining six admin routes and delegated handler

Date: 2027-01-01. Source commit: `da28fe8dffa489dd8d46340589dceefeadcee93b`.
Seven complete files reviewed. This batch adds six route files / seven explicit HTTP exports. Static authorization review only; none of these routes or providers was called.

All route paths below are under `app/api/admin/`. Line numbers refer to the source commit above.

| Route / explicit method export | Identity and role | Resource scope and DB boundary | Additional controls / remaining dependencies |
| --- | --- | --- | --- |
| `openai-readiness/route.ts` POST L9 | getCoreAdmin + primary owner L10-11 | No DB call in route; passes server API key to readiness helper, not caller-supplied resource IDs | Fetch Metadata and exact configured origin L12-14, per-owner process-local gate L15. Provider helper and response redaction not yet audited. |
| `openai-special/route.ts` POST L11 | getCoreAdmin + owner L12-13 | reserveRequest uses verified user.id L25; no arbitrary account supplied by request | Exact origin L14, feature/key gate L15-16, 32KB bounded JSON/parser L17-20, abort and per-user limiter. Budget and provider helper implementations still need downstream review; no owner budget bypass in route. |
| `reconciliation-preview/route.ts` POST L11 (const factory export) | Delegates verifiedUser=getCoreAdmin and isOwner=isCoreOwnerId L13-14; actual handler inspected below | Privileged client L18; intentionally reads global unresolved billing holds L21-24, then correlated usage/link IDs L27-40. This is owner operations, not tenant-scoped access. | Handler denies non-owner/anonymous before preview. Query bounded by MAX_RECONCILIATION_PREVIEW; cursor derives from DB rows, not request; no writes in route. Report aggregation/redaction and consistency helper still need complete review. |
| `routing/route.ts` GET L7 | getCoreAdmin + owner L8-9 | In-process routing snapshot L10; no DB access in route | accountJson; snapshot payload helper not yet audited. |
| `support/route.ts` GET L8 | getCoreAdmin L7,9; additional configured admins are permitted | Admin client L13, global ticket SELECT, no user filter by design. Selected fields include ticket body, exclude user_id. Bounded to 50 L14. | Filter allowlist L10-11; private/no-store. Role design allows all configured admins to see ticket contents; owner-only is NOT implemented here. Confirm intended operational access. |
| `support/route.ts` POST L19 | getCoreAdmin L20; additional admins permitted | Admin client and service RPC nexus_support_update L25; arbitrary parsed ticket ID is intentional support role authority | Exact origin L21, bounded JSON L22, parseSupportUpdate L23; RPC success required, stale/missing returns 409. Parser and final grants require follow-up; source RPC portions were seen in Batch 02. |
| `vector-benchmark/route.ts` POST L11 | getCoreAdmin + owner L13-14 | Fixed benchmark reserve callback binds user.id L26; no caller account parameter | Body/action shape L15-19; clear_public_report action before feature/rate gate is still owner-guarded. Feature/key gate L20, serialized process-local limiter L21-23. NO route-local Origin check; browser-write protection depends on proxy.ts -> allowedBrowserWrite. Treat as defense-in-depth gap, not a proven CSRF bypass. Benchmark execution/provider helpers pending. |

## Delegated reconciliation authorization

`lib/billing/reconciliation-preview-http.ts` (complete, L1-28):

- L15-16 obtains verified user and rejects missing, anonymous or non-owner identity before preview can run.
- L17 requires both feature flags.
- L18 exact-origin check, L19 abort rejection.
- L21 rejects ALL request bodies and query parameters, so callers cannot select another user's operation or inject the cursor.
- L22-27 process-local rate/in-flight guard, 20-second abort signal, bounded error and finally reset.

## Classification and coverage

Confirmed source controls, not runtime PASS: all seven methods have server-side role checks, including the factory-produced handler. No unguarded privileged call was identified in these inspected route bodies. Missing tenant filters in the reconciliation/support admin operations are intentional broad role access and are NOT automatically IDOR findings.

Potential policy/defense gaps: support access is admin-wide rather than primary-owner-only; vector benchmark depends on shared browser-write middleware; process-local limiters do not establish cross-instance quotas. No exploit established, no security control changed.

Cumulative fully read route bodies: 9/41 (3 in Batch 01 plus 6 here). Fully catalogued explicit methods in those routes: 10. The initial ten-route method-only scan also covers seven admin files whose bodies still need review; do not confuse method enumeration with full-body coverage.

Service-role use added: reconciliation-preview L18; support GET L13 and POST L25. Inventory remains incomplete globally.

Runtime results: not executed. Database/RLS/provider interactions: not executed. No production credentials or user data accessed.

Resume: the seven initially method-enumerated admin files remaining for full-body review are commercial-readiness, developer-access, haiku-benchmark, image-assets, image-lifecycle-probe, image-storage-probe and model-benchmark. Review these as Batch 04 before moving to non-admin routes.
