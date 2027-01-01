# TASK-002 / Batch 11 - Executed offline tenant boundary tests

Date: 2027-01-01. Application source SHA: `da28fe8dffa489dd8d46340589dceefeadcee93b`.
Test commit: `8fbd6430864f9d3448d10702fe3fb5360b99a31d`.
Test file: `tests/tenant-boundary-offline.test.mjs`.
Verified remote/local test Git blob: `c05b96111ed746f1916853903598436040d08d65`.

## Additional source review (eight complete files)

| File | Source anchors | Property reviewed |
| --- | --- | --- |
| `lib/workspace/memory-access.ts` | L4-9 | Feature/UUID/rollout validation; exact expected-account equality. Owner rollout does not change request identity. |
| `lib/workspace/memory-snapshot.ts` | L6-38 | Safe revisions; exact snapshot/record field sets; bounded record count, text, bytes, categories and timestamps. Body account fields are not accepted. |
| `lib/core/alpha4-canary.ts` | L3-10 | At most two validated normalized UUIDs; invalid/duplicate lists fail closed. Not an entitlement or admin grant. |
| `lib/core/fixed-window-rate-gate.ts` | L2-25 | Per-account counters, bounded map, no eviction of a live account to admit another. Process-local overload control, not distributed quota. |
| `lib/core/request-guard.ts` | L2-27 | JSON content type, Fetch Metadata, byte/deadline/abort limits, fatal UTF-8, object-only body. No external connection. |
| `lib/workspace/canvas-cloud.ts` | L6-26 | Exact snapshot shape, revision bounds, validated draft; non-anonymous UUID rollout and exact account-header match. |
| `lib/workspace/canvas-draft.ts` | L9-23; L24-43 | Bounded document and version data; reconstructs allowed fields; browser draft envelope binds account. |
| `lib/workspace/canvas-versions.ts` | L2-26 | Bounded version count/bytes; deterministic version selection; no network/store credentials. |

Previously reviewed Memory/Canvas HTTP handlers and special-origin helper were reused, not counted as newly audited files.

## Actual execution evidence

The checkout network still cannot resolve github.com, and docker/supabase/psql/postgres are absent. Instead of claiming all testing blocked, eleven dependency-free source files were materialized from the GitHub connector's returned content in a disposable local directory. Each file's Git blob SHA-1 (including blob header) matched the pinned repository blob before execution. The application implementations were not rewritten or substituted. Type-only imports are stripped by Node; no package installation or production environment file was used.

Command:

```sh
env -i PATH="$PATH" node --experimental-strip-types --test tests/tenant-boundary-offline.test.mjs
```

Node: `v22.16.0`. Exit status: **0**. **32 passed, 0 failed, 0 skipped**. A fetch guard throws on any attempted network access and asserts a final count of **0**. The inspected dependency graph does not use another network transport. Explicit fixture environment flags use `https://tenant-fixture.invalid`; inherited environment was removed. Source manifest, individual case results and raw-TAP digest are retained in [offline-result.json](evidence/offline-result.json).

Raw TAP SHA-256: `17c2b853c5dd6f620fa9cb7dc9a0b26653a44f4020d857a51e8900d177e1ac07`.

## What passed

For both actual Memory and Canvas HTTP helpers: missing/anonymous identity and verifier rejection prevent store callbacks; missing/forged account headers reject A-to-B and B-to-A read/update/clear; query selectors cannot override server identity; injected body owner fields reject; own create/update/clear preserves the other account; stale revision conflicts; missing/null/foreign/cross-site origins deny writes; disabled/excluded rollout, aborted requests and store failures fail closed; primary-owner rollout cannot bypass account matching; rate counters remain account-specific.

These are protection/regression tests for existing controls, not a claim that a discovered exploit was fixed. No confirmed exploitable defect was established in this batch, so no runtime security control was changed.

## What these tests do NOT establish

The verifier and in-memory store are injected. A/B are synthetic UUID fixtures, NOT real Supabase Auth accounts. Invalid/expired sessions simulate the verifier rejecting; no JWT is issued, parsed, signed or expired by Supabase. Clearing records/doc is a logical operation in the fixture, NOT a SQL DELETE test. Revision checks in the fixture do not prove PostgreSQL atomicity. No Next.js deployment, database, RLS, storage policy, provider callback or live service is exercised.

Not run: real A/B SQL/HTTP CRUD, anon/authenticated/service-role privilege tests, actual missing/invalid/expired Supabase sessions, migration application, full npm test/lint/build, real provider/sandbox acceptance. Existing unrelated CI results must not be substituted for this evidence.

## Resume

41/41 route bodies, 61 explicit exports remain catalogued; 10/14 migration files complete. Close security-critical helper call paths and remaining four migrations next. Full TASK-002 acceptance remains open pending SQL reconciliation and isolated Supabase/PostgreSQL integration. All changes so far are audit documents and this new regression test; main and production untouched.
