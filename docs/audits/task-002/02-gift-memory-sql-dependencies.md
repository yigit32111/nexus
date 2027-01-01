# TASK-002 / Batch 02 - Gift, readiness and SQL dependency follow-up

Date: 2027-01-01. Source commit: `da28fe8dffa489dd8d46340589dceefeadcee93b`.
Static review only. No production queries or runtime authorization tests.

Six distinct files were inspected. Five were read completely; the large RPC migration was read only in relevant sections. It is NOT counted as a completed migration audit.

| File | Scope | Findings |
| --- | --- | --- |
| `lib/billing/gift-policy.ts` | Complete, L1-11 | Grant/revoke parser requires UUID, literal confirm=true, exact key counts, allowed action, days 7/30 and bounded allowance enum. Normalizes UUID to lowercase. No arbitrary owner field is accepted. |
| `lib/billing/gift-pro.ts` | Complete, L1-25 | `server-only`. Feature flag and non-test billing mode gate access. L11 passes the supplied user ID to service-only status RPC; callers must provide a verified ID. L12-14 reject errors, invalid/negative/out-of-range remaining credit, expired or malformed expiration. Availability validates server provider configuration and caps budget. Its createAdminClient calls are at L11 and L21. |
| `lib/workspace/memory-readiness.ts` | Complete, L1-8 | Converts failures and non-true results into false; both checks must pass. This helper does not itself enforce read-only DB operations. |
| `supabase/migrations/20261226195357_nexus_billing_grant_ownership.sql` | Complete, L1-33 | Composite FK binds subscription and user. Updated grant function is SECURITY INVOKER, empty search_path, account advisory lock and same user/subscription conflict predicate; mismatches raise 23514. Revokes PUBLIC/anon/authenticated, grants EXECUTE only service_role. No new table, RLS policy, SECURITY DEFINER or public grant. Previous grant implementation is superseded by this migration. |
| `supabase/migrations/20261229191034_nexus_retention_and_ownership.sql` | Complete, L1-52 | Default-model retirement trigger pins preference update to old.user_id and provider connection prefix. Both trigger functions are SECURITY INVOKER with empty search_path and browser EXECUTE revoked. New maintenance singleton enables RLS; browser and PUBLIC grants revoked, service_role receives only SELECT/UPDATE. Cleanup trigger is global cache maintenance, not user-data enumeration. No SECURITY DEFINER. |
| `supabase/migrations/20261208153430_nexus_fresh_rpc_functions.sql` | PARTIAL: gift grant/reserve/revoke/settle/status, image-storage functions, knowledge/memory and support portions | Gift grant/revoke are service-only functions, reject null/self owner-target, serialize on core limits; grant enforces enum bounds and catches target FK failures. They do NOT independently validate owner against the application admin environment; the trusted route boundary is essential. Memory-write rejects null p_user/negative p_expected before DML, confirming the readiness route's claimed early-exit in this source definition. Memory writes bind user_id and expected revision. Exact line anchors and reconciliation of all subsequent definitions remain for the full SQL audit. |

## Three previously flagged privileged routes: follow-up

- Correlation canary: route and helper owner linkage are documented in Batch 01; provider metadata transport remains outside that reviewed scope.
- Gift Pro: input parser and service-only RPC definitions now support the route's owner-only design. Actual installed privileges/constraints are not verified, and no grant/revoke was executed.
- Memory readiness: the migration's memory-write body returns NULL before INSERT/UPDATE for the route's null-account/negative-revision probe. This proves a source property, NOT deployed-schema equivalence. The route was not called.

## Classification and counts

No exploitable vulnerability confirmed. Trust boundary requiring regression coverage: privileged RPCs accept explicit account/owner parameters and rely on application identity checks plus EXECUTE revocation. Do not expose these functions to authenticated/anon roles.

Completed SQL files: 2 of 14. Large initial RPC migration: partial, not complete. Service-role call inventory is still partial; do not treat the calls recorded here as exhaustive.

Runtime: no DB, HTTP, migration, JWT or cross-account tests executed. Source inspection is not a PASS result. No application or migration files changed.

Resume: Batch 03 starts the six remaining admin routes from openai-readiness through vector-benchmark. The seven previously method-enumerated admin routes not covered by Batch 01 still need full authorization-body review. Full migration review must revisit only unread ranges and final effective definitions, not re-audit the two small completed migrations.
