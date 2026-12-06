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
Not provisioned by this PR. Prepare a separate disposable Supabase test project or local stack with reviewed schema, two new verified-email non-admin Free users, explicit memory/Canvas canary authorization for those IDs, and no real customer data. Bind a separately built NEXUS candidate to 127.0.0.1:3002 with the exact RENDER_GIT_COMMIT and NEXT_PUBLIC_APP_URL. Use only dedicated staging credentials, never copy production environment variables. Leave payments, paid models and real image generation disabled. If real free provider calls are desired, use a dedicated owner-authorized zero-budget test key with provider-side spending cap and disable paid search/embedding providers. Real web access can still use provider quotas. No service role is given to the browser. Do not share credentials in chat or commit them. Local staging config and provisioning must be reviewed before running.

PowerShell (replace placeholders with disposable IDs and exact 40-character build SHA):
```powershell
$env:NEXUS_TEST_ISOLATED_ONLY="yes"
$env:NEXUS_TEST_ACCOUNT_A="<disposable UUID A>"
$env:NEXUS_TEST_ACCOUNT_B="<disposable UUID B>"
$env:NEXUS_TEST_BUILD_COMMIT="<exact SHA>"
# Optional, only after verifying separate zero-spend provider configuration:
$env:NEXUS_TEST_FREE_PROVIDER="yes"
node scripts/full-system-stage.mjs
```
Sign in manually in two fresh browser contexts. The script requires explicit isolation confirmation, exact build and two distinct non-admin Free accounts with paid models and payments disabled. No auto signup, credential capture, login state export, arbitrary target, retries or real payment. Existing snapshot acceptance verifies empty synthetic data, writes/reads, account isolation, stale revisions and safe cleanup. Use new disposable accounts for each run. Optional three sequential fixed Auto chat cases (math, example.com link, public research); stops on first failed or unverified zero-cost response. Reports measured latency and source presence, not general accuracy or a production capacity claim. One chat request may involve multiple bounded server calls; use provider-side budget restrictions. No live provider test runs in CI.

## Coverage still required before Stable
| Domain | Automated coverage | Still required |
|---|---|---|
| Public pages and mobile/desktop | HTTP and Chromium/WebKit fixtures | Physical device, complete action inventory and accessibility |
| Auth | Public forms, access boundaries, simulated logged-in UI | Real staging signup, confirmation, reset and logout |
| Chat, research, Link Reader | Unit/fixture and optional three real staged chats | Broader source-claim review, streaming, failure and language scenarios |
| Memory / Canvas / Knowledge | SQL isolation, queue and retrieval fixtures, optional real snapshot checks | Real staged embedding/index lifecycle and cross-device recall |
| Files / images | Export, parser, storage/ownership and quota fixtures | Real private image generation and lifecycle in isolated approved setup |
| Billing / quotas | Isolated SQL ledger, refunds, reservations, concurrent claims | Adult-supervised test-mode checkout/webhooks in separate sandbox; no real purchase |
| Performance | Fixed loopback load, optional sequential staged chat timing | Controlled staging measurements; no production load |
| Security | Auth boundary/CSP/ownership assertions and existing CI audit | Independent authorized review; no active scanning of production |

No schema, permission, rate-limit, production rollout or billing changes. This is a bounded orchestration baseline, not Stable certification.

## First fixture run (2026-12-06)
Run 47652800827: production build, HTTP boundaries, public Chromium/WebKit UI, authenticated WebKit fixture and bounded local load passed. Chromium authenticated fixture failed the exact Canvas filename assertion (expected Turkish title, observed download). Standard Release CI 47652800757 passed 805/805 tests, both browser suites and load. The isolated child environment had omitted locale variables; explicitly set C.UTF-8 on Linux while retaining the strict filename assertion and credential allowlist. Locale is a suspected cause, not yet proven; fresh CI required. Local fixture load: 176 requests, concurrency 8, p50 33 ms, p95 111 ms, max 315 ms. No real provider/account test, production load or source fidelity claim.
