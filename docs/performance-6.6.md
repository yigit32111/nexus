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
