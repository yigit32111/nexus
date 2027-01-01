# TASK-002 / Batch 06 - Eight additional SQL migrations

Date: 2027-01-01. Source SHA: `da28fe8dffa489dd8d46340589dceefeadcee93b`.
Eight complete SQL files reviewed. All paths below are under `supabase/migrations/`. No SQL was executed, no hosted metadata was queried, and deployed privileges were not inspected.

| File | Source evidence | RLS / grants / privilege and isolation assessment |
| --- | --- | --- |
| `20261208152755_prepare_vector_extension.sql` | L1 | Installs vector into extensions schema. No table, policy, GRANT or SECURITY DEFINER. Runtime extension privileges/version not checked. |
| `20261215154838_work_task_jobs.sql` | L3-14 | user_id primary key references auth.users; RLS enabled L11, browser/PUBLIC rights revoked L12, CRUD granted service_role L13. No browser policy. Therefore all account isolation for this table depends on verified server account filtering, not a service-role RLS policy. |
| `20261215160747_resumable_chat_turns.sql` | L2-12; function bodies L14-80 | Turn table is service-only with RLS enabled. Both functions SECURITY INVOKER with empty search_path. Begin selects/updates chat by id AND user_id; insert conflicts fail rather than replacing another owner's chat. Checkpoint reads turn by user_id/id/status and updates chat with user predicate. RPC EXECUTE revoked from PUBLIC/anon/authenticated, granted only service_role. chat_id FK alone is not composite ownership; functions supply binding, other writers still need review. Begin definition is later replaced (below). |
| `20261215185112_nexus_resumable_chat_server_permissions.sql` | L1 | Adds SELECT/INSERT/UPDATE on nexus_chats only to service_role. No browser-role expansion and no policy/function change. Does not constrain service-role row access. |
| `20261216131554_nexus_work_task_dispatch_claims.sql` | L1-13 | Adds bounded dispatch phase/cursor fields; no new role grants, policies or functions. Existing service-only boundary retained. Comments require draining old workers; operational migration safety not executed/verified. |
| `20261226203856_nexus_chat_capacity_and_presence.sql` | L5-22; L24-62 | Presence write moved to private SECURITY DEFINER helper with empty search_path, no caller account parameter, auth.uid() non-null check and account-bound upsert. Public wrapper is SECURITY INVOKER; anon/PUBLIC execution revoked, authenticated execution explicitly granted. Private schema USAGE alone is not row authorization; this helper is safe in source because identity comes from auth.uid(), not an argument. Begin-chat replacement retains user ownership predicates and service-only EXECUTE, changes payload/time limits. These are the effective begin/presence definitions at the pinned source commit, not the initial definitions. |
| `20261227150405_free_extra_credits_and_monthly_allowance.sql` | L3-16; L20-47 | Replaces balance/reservation functions, SECURITY INVOKER by default; service-only EXECUTE with browser/PUBLIC revocation. Balance and reservations filter p_user; account advisory lock and bounded amount. Caller must bind p_user to verified account. Uses search_path=public rather than empty; no SECURITY DEFINER, but untrusted CREATE privileges on public still require checking in isolated DB. No privilege escalation established. |
| `20261229132409_nexus_admin_operations.sql` | L7-33; L37-50 | Two SECURITY INVOKER functions, empty search_path; EXECUTE only service_role. Operations returns bounded aggregate keys, not raw account records. Policy update uses expected-state comparison and writes audit atomically. p_actor is audit identity, NOT a database-side owner check: API route must validate owner before calling it. No RLS/policy changes in this migration. |

## Effective-definition notes

A later CREATE OR REPLACE matters: reviewing only the initial RPC migration would incorrectly classify the public presence wrapper as SECURITY DEFINER and miss the updated begin-chat behavior. The billed-grant ownership replacement from Batch 02 must also take precedence over its initial body.

The presence helper is an intentional authenticated SECURITY DEFINER exception with no arbitrary user input. Missing explicit WITH CHECK is not automatically a defect: PostgreSQL may inherit USING where applicable. Evaluate effective policy semantics and all applicable permissive policies together, not a keyword-only scan.

## Classification / remaining proof

No confirmed cross-tenant exploit from these eight files. Important trust boundaries: service-only Work/turns, explicit p_user RPCs, and owner-only administrative policy update. The non-composite turn/chat FK is a defense-in-depth concern for future direct privileged writers, not proof of a current attack path.

Completed migration-file reviews: **10/14** (2 in Batch 02 + 8 here). Still open: initial table/RLS/private-bucket migration; full initial RPC migration (partially read); BYOK migration; global-cache migration. Do not infer final table/policy inventory or all grants until those are reconciled.

Runtime RLS, grants, function execution, A/B CRUD, missing/invalid/expired Supabase sessions: **NOT RUN**. No migration applied. No production connection made.

Resume: unread migration files above; preserve this completed set and record final effective definitions after remaining review. Route-body coverage remains 20/41, method catalog 29 explicit exports, downstream call graph partial.
