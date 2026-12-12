# NEXUS-4B RC5 integration preview

Owner-only, explicitly opt-in preview at /nexus-4b and /api/nexus-4b/preview. Uses the existing authenticated owner ID and owner chat entitlement, exact-origin POST, restricted single text request, Redis-backed atomic global dispatch cap (5 per UTC day, 180-second interval), fixed provider hostname, bounded response, timeout and no automatic retry. Router output is a suggestion only and never executes tools. Ordinary chat, Auto, user billing, model catalog and memory are unchanged. No production data is sent automatically. No new dependency.

Disabled by default. Server configuration names are NEXUS_4B_PREVIEW_ENABLED, NEXUS_4B_PREVIEW_BUDGET_APPROVED, NEXUS_4B_ENDPOINT_ID, NEXUS_4B_API_KEY and the existing Redis configuration. No credentials are stored here. Do not enable before an authorized adult/account owner has approved hosting and costs, a verified endpoint exists, and the build, auth, budget and live checks have passed. Request count is not a dollar cap; a timed-out job can still run remotely. The 180-second interval reduces possible overlap but does not guarantee remote job cancellation. No provider endpoint, paid resources or environment settings are created by this change.

Validated Kaggle worker: yigit32111/nexus-4b commit 6695f87, base revision 1cfa9a7208912126459214e8b04321603b3df60c, adapter revision 9e7bb81542e2e8c2a6827091edcd6e2ee95a865e. Docker build, provider deployment and application CI remain unverified.

Tests: node --experimental-strip-types --test tests/nexus-4b-preview.test.mjs. These are mock transport tests, not live or authorization integration tests. Before opening normal chat access: integrate authoritative cost accounting, user opt-in, provider availability, model selector, end-to-end tenant isolation, tool authorization and fallback, and streaming semantics. Never label GPU inference as free.

## Model picker entry

The All filter in the existing model picker can show a separate NEXUS-4B preview link. The client only checks status for a verified admin account while the picker is open; the server GET still requires the exact owner and existing owner chat entitlement. Unauthenticated, unauthorized, malformed and failed status responses hide the entry. A configured=false/disabled preview is labeled closed. The link does not change the selected model, OpenRouter catalog, favorites, normal chat routing or billing. No prefetch. This is not a selectable normal chat model. UI and full application build remain to be verified.

## Local development GPU connection

The owner preview supports an explicit local-only transport with NEXUS_4B_LOCAL_DEV=true, NEXUS_4B_PREVIEW_ENABLED=true and NEXUS_4B_LOCAL_API_KEY set to the ephemeral 43-character key printed by the worker's tests/local_http.py --serve command. It is available only with NODE_ENV=development, fixed to http://127.0.0.1:8765/v1/inference, and must run Next.js directly on the same host. Publish the Docker port only as -p 127.0.0.1:8765:8765. Keep the key in the local gitignored server environment, never NEXT_PUBLIC or Render. Use the local app origin for NEXT_PUBLIC_APP_URL; retain existing owner entitlement, Redis configuration, global quota and CSRF checks. No cloud budget approval required for this transport. Setting the local flag in production fails closed without falling back to RunPod. No public tunnel or remote access. Stop the worker with Ctrl+C when done.

Developer reports the local Docker build, imports, RTX 3050 CUDA access (4 GiB total), local model smoke and local HTTP smoke succeeded. Detailed local GPU inference timings and memory peaks were not supplied. Local application integration and full build are not yet verified. This is not a production endpoint.

Local development uses separate Redis quota keys to avoid consuming the production preview allowance. The UI identifies local GPU transport but configured status does not establish live worker health. Local Next.js startup still requires the existing owner authentication and Redis environment. Run the targeted test suite before starting the UI. No production activation.
