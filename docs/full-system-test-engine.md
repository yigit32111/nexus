# NEXUS Full System Test Engine 1.0

## Automated fixture mode
GitHub Actions → NEXUS Full System Test Engine → Run workflow. Runs lint, unit/regression tests, real production-build HTTP tests, public mobile and desktop UI, mock-authenticated browser journeys, isolated PostgreSQL ledger/tenant tests and bounded loopback load. No production credentials or account data, real payment or live load. The report intentionally marks real providers/accounts untested. The current existing browser and SQL suites are reused; not all controls/pages are exercised and coverage must not be represented as 100%.

Local use: use a fresh disposable checkout with no .env files (except .env.example), install dependencies and matching Playwright browsers. On PowerShell:
```powershell
npm.cmd ci
npx.cmd playwright install chromium webkit
$env:NEXUS_TEST_FIXTURE_ONLY="yes"
node scripts/full-system-fixture.mjs
```
The runner builds with fixture values, binds to 127.0.0.1:3001, refuses an occupied port, and shuts down its child. Load uses existing fixed 176-request concurrency-8 local suite. JSON output in test-results/full-system-fixture.json. Never aim at production.

## Real isolated staging mode
Not provisioned by this PR. Prepare a separate disposable hosted Supabase test project with reviewed schema, two new verified-email non-admin Free users, explicit memory/Canvas canary authorization for those IDs, and no real customer data. The guarded launcher builds the exact clean candidate and binds it to 127.0.0.1:3002. Set the separate project reference and keys using staging-specific environment variables; never put secret values in source, shell history or chat. Use only dedicated staging credentials, never copy production environment variables. Leave payments, paid models and real image generation disabled. If real free provider calls are desired, use a dedicated owner-authorized zero-budget test key with provider-side spending cap and disable paid search/embedding providers. Real web access can still use provider quotas. No service role is given to the browser. Do not share credentials in chat or commit them. Local staging config and provisioning must be reviewed before running.

PowerShell (replace placeholders with disposable IDs and exact 40-character build SHA):
```powershell
$env:NEXUS_TEST_ISOLATED_ONLY="yes"
$env:NEXUS_TEST_ACCOUNT_A="<disposable UUID A>"
$env:NEXUS_TEST_ACCOUNT_B="<disposable UUID B>"
$env:NEXUS_TEST_BUILD_COMMIT="<exact SHA>"
# Optional, only after verifying separate zero-spend provider configuration:
$env:NEXUS_TEST_FREE_PROVIDER="yes"
npm.cmd run test:full:stage
```
Sign in manually in two fresh browser contexts. The script requires explicit isolation confirmation, exact build and two distinct non-admin Free accounts with paid models and payments disabled. No auto signup, credential capture, login state export, arbitrary target, retries or real payment. Existing snapshot acceptance verifies empty synthetic data, writes/reads, account isolation, stale revisions and safe cleanup. Use new disposable accounts for each run. Optional six sequential fixed Auto chat cases (math, example.com link, public research, Turkish translation, code output and SSE); stops on first failed or unverified zero-cost response. Reports measured latency and source presence, not general accuracy or a production capacity claim. One chat request may involve multiple bounded server calls; use provider-side budget restrictions. No live provider test runs in CI.

## Coverage still required before Stable
| Domain | Automated coverage | Still required |
|---|---|---|
| Public pages and mobile/desktop | HTTP and Chromium/WebKit fixtures | Physical device, complete action inventory and accessibility |
| Auth | Public forms, access boundaries, simulated logged-in UI | Real staging signup, confirmation, reset and logout |
| Chat, research, Link Reader | Unit/fixture and optional six real staged chats | Broader source-claim review, streaming, failure and language scenarios |
| Memory / Canvas / Knowledge | SQL isolation, queue and retrieval fixtures, optional real snapshot checks | Real staged embedding/index lifecycle and cross-device recall |
| Files / images | Export, parser, storage/ownership and quota fixtures | Real private image generation and lifecycle in isolated approved setup |
| Billing / quotas | Isolated SQL ledger, refunds, reservations, concurrent claims | Adult-supervised test-mode checkout/webhooks in separate sandbox; no real purchase |
| Performance | Fixed loopback load, optional sequential staged chat timing | Controlled staging measurements; no production load |
| Security | Auth boundary/CSP/ownership assertions and existing CI audit | Independent authorized review; no active scanning of production |

No schema, permission, rate-limit, production rollout or billing changes. This is a bounded orchestration baseline, not Stable certification.

## First fixture run (2026-12-06)
Run 47652800827: production build, HTTP boundaries, public Chromium/WebKit UI, authenticated WebKit fixture and bounded local load passed. Chromium authenticated fixture failed the exact Canvas filename assertion (expected Turkish title, observed download). Standard Release CI 47652800757 passed 805/805 tests, both browser suites and load. The isolated child environment had omitted locale variables; explicitly set C.UTF-8 on Linux while retaining the strict filename assertion and credential allowlist. Locale is a suspected cause, not yet proven; fresh CI required. Local fixture load: 176 requests, concurrency 8, p50 33 ms, p95 111 ms, max 315 ms. No real provider/account test, production load or source fidelity claim.

## Real provider acceptance extension
Provider-only mode: set NEXUS_TEST_STAGE_MODE=provider and NEXUS_TEST_FREE_PROVIDER=yes. Requires two normally authenticated, disposable Free staging sessions, configured OpenRouter and exact candidate build. Explicit FREE confirmation is required after isolation confirmation. No production or arbitrary target, no secret capture. The six requests use Auto model routing with manual intelligence preferences to avoid an extra planner or automatic research expansion. Real search and Link Reader remain separately checked. JSON and buffered SSE must report completed output, actual model identity ending in :free, measured token usage and exactly zero reported completion cost. Unknown cost, bad answer, missing final stream marker, malformed response or missing expected evidence fails and stops; no retries by the runner. The server can still perform its own bounded fallback or search calls; use dedicated provider-side limits. Server-reported first-token latency is not a client timing measurement. Source presence is not claim-level verification; external search cost is not measured. Actual run requires isolated staging provisioning and is not yet verified.

## Guarded staging launcher
Run npm run test:full:stage from a clean dedicated checkout without .env files. In addition to the earlier account, commit and mode variables, set NEXUS_TEST_STAGE_PROJECT_REF, NEXUS_TEST_STAGE_PUBLISHABLE_KEY and NEXUS_TEST_STAGE_SECRET_KEY using the separate project's settings. For real-provider mode also set NEXUS_TEST_STAGE_OPENROUTER_KEY using a dedicated zero-spend provider key. Use a secure local environment mechanism for secrets. The launcher refuses the production project reference, arbitrary origins, stale/modified committed source and occupied port; reads the staging core limits and requires paid_enabled=false. Only a narrow allowlist is passed to the local application, with no real payment, admin, paid search or embedding keys. The acceptance browser process does not receive server keys. The launcher does not create a database or apply schema, and staging remains untested until a new project is provisioned and its schema verified. The legacy migrations include dependencies on existing base tables and two historical malformed names; do not blindly replay them. WebKit's intermittent welcome RSC prefetch failure is addressed by disabling automatic prefetch on the welcome self-links; fresh CI must confirm.

## Dedicated staging project and automatic synthetic login
The separate hosted project `nexus-staging` was provisioned in Frankfurt with no production rows. Staging-only base schema and reviewed migration sequence installed 32 RLS-enabled tables; quotas are 12 requests/account/day, 24 total, zero paid and image budgets. The Presence security advisor warning is retained for review: its existing no-argument SECURITY DEFINER RPC derives its write target from auth.uid(); no extra client grants were added. For automatic synthetic accounts, use `npm run test:full:stage:provision` from an exact clean checkout, with NEXUS_TEST_PROVISION_ACCOUNTS=yes, NEXUS_TEST_ISOLATED_ONLY=yes, NEXUS_TEST_STAGE_PROJECT_REF=hscpivhzzpmrgiexzkcx and NEXUS_TEST_BUILD_COMMIT set to the current checkout SHA. Set dedicated publishable and server-only secret values through a secure local environment, not chat, source or shell history. Optionally enable free-provider mode only with a separate zero-spend provider key. The command verifies the exact staging project and strict quotas before prompting CREATE, creates at most two random synthetic email/password users via the documented server-only Auth admin API, then runs the normal login UI in isolated browser contexts. Confirmation is simulated by admin creation, not an email delivery test. No account passwords or IDs are printed or saved, and no production keys are used. Accounts are intentionally retained in staging for manual review; no automatic destructive cleanup. If any call fails, stop without retries. Real provider results remain unverified until the command actually runs with dedicated credentials. No-provider run evaluates only selected account/snapshot scenarios, not AI.

## Manual GitHub Actions acceptance
After merge, create the GitHub Environment named nexus-staging, restrict deployments to main, and configure its environment secrets STAGING_SUPABASE_PUBLISHABLE_KEY, STAGING_SUPABASE_SECRET_KEY, and (only for real AI) STAGING_OPENROUTER_KEY. Use dedicated staging keys, never copy production credentials or share them in chat. Enable environment review controls where the repository plan supports them. Run Actions → NEXUS Real Staging Acceptance → Run workflow on main. Select snapshots for no provider calls, or real_ai for snapshots plus six real free AI scenarios. Explicitly confirm isolation and, for real_ai, zero-spend provider restrictions. The workflow is manual-only, serialized and limited to main, and does not pass secrets to the dependency installation step. The runtime checks the exact checkout, dedicated project and zero budgets plus bounded request quotas. The report records the selected scope, commit and checks without synthetic passwords or provider keys. It does not certify email delivery, external search billing, source fidelity, or full production readiness. CI fixture tests remain separate and do not use any staging credentials. The GitHub Environment secrets must be added by an authorized owner before the first real run; no secrets are configured or actual provider calls made by this PR.
