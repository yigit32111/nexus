# NEXUS 6.6 performance candidate — rollout plan

## Implemented in this candidate
- Conservative greeting fast path; normalized Turkish routing intent and health-aware free model ranking.
- Optional paid streaming: `NEXUS_PAID_STREAMING_ENABLED=true` (default disabled). Normal reserve and idempotent settlement remain authoritative. A disconnected client must not stop paid usage accounting. Missing or ambiguous usage retains pending reservations rather than assuming zero.
- Approximate provider completion tokens/s for a measured, non-cached stream; short or unmeasured windows are excluded.
- Owner-session-only model benchmark: 24 fixed fictional cases, six categories; existing chat endpoint, memory off, web off, cache bypass. It measures model, score, timings, tokens, cost and planner mode. The admin UI runs one Auto case at a time. Results are session-local, not a persistent leaderboard.

## Release gates
- All CI, build, authorization and browser tests must pass.
- Test paid SSE with complete, missing and duplicate usage, provider errors, timeout, client cancel, exact reservation and reconciliation in an isolated environment before enabling the flag in production.
- Compare routing on matched prompts; report sample counts and medians. Unknown or unmeasured results are not successes.
- No actual provider calls or billing changes are made by the unit tests.

## Developer API 2.0 — pending, not exposed
The old external developer MCP has been retired. Do not republish it or add paid execution to the public diagnostics endpoint. First establish a verified, private OAuth resource and pinned client/subject; the owner must separately grant execution for a short window in Admin Center. External connection requires explicit user consent.

Allow only fixed benchmark case IDs and Auto or the exact catalog-verified Haiku ID. Never accept arbitrary account IDs, provider URLs, credentials, unrestricted prompts, user chat history, or billing mutations. Keep the public MCP synthetic/read-only.

Paid benchmark requires a durable, transactional per-grant budget ledger: at most 300000 micro-USD (0.30 USD) including outstanding reservations, at most 24 calls, expiration and revocation, one active execution lease, fail-closed unknown costs and idempotent settlement. Reserve conservatively before provider execution and require the existing account-level credit reservation too; use the minimum of both limits and provider price ceilings. Refuse calls if either ledger cannot be verified. Do not silently replenish or bypass the grant. Keep Haiku benchmark disabled until this is implemented, audited, and explicitly authorized by the owner. Provider-reported costs can differ from estimates; a provider-side hard limit is needed for an absolute external spending guarantee.

## Evaluation targets (not measured yet)
Compare Auto and Haiku on the same 24 cases; log model identity, success and error rate, TTFT, total time, observed token rate, prompt/completion tokens, cost and planner overhead. Use p50/p95 with enough samples, distinguish streaming/non-streaming, cold/warm caches, and report test scope. Do not promote a model from a small sample; require benchmark evidence before quality-based routing.

Targets: reduce redundant planner calls, improve p50 TTFT toward 2 seconds where provider permits, retain zero-priced Auto candidates, preserve tenant isolation and settlement. These are targets, not service guarantees.

## Isolated Haiku benchmark candidate (PR #90)
This is an owner-session-only benchmark, not a general chat API and not the retired external MCP. Its measured time covers an isolated streaming provider call plus reservations, rather than the entire NEXUS chat pipeline. It does not grant any external connector access.

Deployment gates: pass the updated CI, review the database setup, apply it only after approval and verify both reservation ledgers. Set `NEXUS_BENCHMARK_API_KEY` to a separate OpenRouter inference key with a non-resetting credit limit no higher than $0.30 and BYOK included in the limit. Do not use the application's regular key or a management key. The server checks `GET /api/v1/key` before paid execution. Set `NEXUS_PAID_BENCHMARK_ENABLED=true` only after those gates. The flag defaults to disabled. Never paste credentials in chat or commit them to the repository.

The owner can then explicitly approve the 15-minute campaign in Admin Center > Haiku benchmark. A single campaign is non-renewing, with 24 unique fixed cases and at most one unresolved hold. Revocation prevents further reservations; it cannot guarantee cancellation of an already dispatched provider request. A cost overrun is accounted for and blocks later calls. The provider key limit is additional protection, not a guarantee against provider-side delayed accounting or overshoot. Do not activate the feature before verifying the actual provider account policy.
