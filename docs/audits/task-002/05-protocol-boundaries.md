# TASK-002 / Batch 05 - Protocol boundaries

Date: 2027-01-01. Source SHA: `da28fe8dffa489dd8d46340589dceefeadcee93b`.
Eight complete files: four route files plus developer-auth, public-mcp-guard, paddle-sandbox and developer-mcp helpers. Source-only observations; no live calls.

## Explicit route methods

| File / method and line | Authentication / role | Ownership / database use | Caveats |
| --- | --- | --- | --- |
| `app/api/mcp/route.ts` POST L15 | Deliberately public, NOT a session authentication endpoint | Fixed no-argument diagnostic tools, no DB call in route | Flag/origin guard L9-14; global process-local rate/concurrency gate; 16KB/4s JSON. Source dispatcher reviewed below. |
| same GET L26 | Public origin/flag checks, then 405 | No resource access | Only POST allowed. |
| same DELETE L27 | Public origin/flag checks, then 405 | No deletion | Explicit export does not imply a destructive operation. |
| `app/api/developer-mcp/route.ts` POST L24 | Independent pinned OAuth bearer verification L25-32, NOT Supabase cookies | Administrative status/preview requires active owner grant L52-58; benchmark claims a lease and rechecks it before reservation and before return L64-70 | tools/list and access-status are available to verified OAuth identity before an active grant; no arbitrary account execution. Origin, when present, must match fixed deployment URL. Full store/lease SQL dependencies pending. |
| same GET L75 | Config, origin, OAuth verification L76-79 | Returns 405 after auth, no account data | Disabled returns 404. |
| same DELETE L82 | Config only; returns 404/405 | No deletion or DB access | No auth is needed to receive an empty method-not-allowed response; not a demonstrated bypass. |
| `app/api/billing/webhook/route.ts` POST L9 | Provider signature, NOT browser session | Paddle callback creates privileged RPC client only after verifiedWebhook. Lemon branch verifies raw-body HMAC L18-22 before DB L30, binds store/test mode L28, checks signed checkout account proof L34-35 or existing subscription ownership L39-54 | Provider event handlers, Lemon matches/checkEnvironment and idempotency need follow-up. Intentional cross-account payment update must be constrained by provider binding, not auth.uid(). |
| `app/api/python-sandbox/route.ts` GET L5 | auth.getUser error/missing-user => 401 L6-7, then hasWorkAccess(user.id) L8 | No database resource selector in route; serves generated HTML, NOT server-side Python execution | Per-response CSP, SAMEORIGIN, no-referrer, no-store L9. Work-access and browser runtime/message-channel implementation still need review; middleware exemption is NOT anonymous access. |

## Reviewed helpers

- `lib/core/public-mcp-guard.ts` L6-12: permits originless non-browser clients by design; otherwise exact configured HTTPS origin. Does not trust Host for identity. L16-28 bounds global process-local requests/concurrency; release is idempotent. No distributed quota claim.
- `lib/core/developer-mcp.ts` L17-45: JSON-RPC envelope validation; only five fixed tools and empty arguments; unknown tool rejected. No admin execution/shell operation in dispatcher. Two imported payload sources (`diagnostic-fixtures.ts`, `developer-report.ts`) still require complete content review before certifying absence of private fields.
- `lib/core/developer-auth.ts`: feature-gated server configuration; WorkOS/Auth0 issuer/subject/client pinned; introspection endpoint same-origin with configured issuer. Requires exact exclusive resource audience, scope and bounded future expiry. Signed JWT path accepts RS256 only, prohibits token-specified JWK/JWKS URLs, fetches only configured issuer keys with redirect rejection, caps response/key counts, checks unique kid, RSA size and signature, then revalidates claims. No actual OAuth/JWKS request was sent. Performance candidate: keys are fetched with no-store on each signed-token verification; NOT an authorization defect.
- `lib/billing/paddle-sandbox.ts`: sandbox checkout binds returned transaction to HMAC(account) and configured price/quantity. `verifiedWebhook` requires one timestamp within 5 seconds, raw-byte HMAC with timing-safe comparison, bounded body and event identifier/type validation before invoking apply. Sandbox webhook only logs validated event identifiers; it does not use the supplied production apply callback. Replay/idempotency remains a downstream event-handler concern; timestamp tolerance alone is not deduplication.

## Classification

No exploitable authorization bypass established. Public MCP is an explicit public synthetic surface; Developer MCP is separate OAuth plus revocable execution grant. Billing is a signed provider surface. Python Sandbox is authenticated and Work-entitled despite its proxy fast path.

Potential risks / verification needs: fixed Developer MCP origin is deployment-specific; signed JWT JWKS per-request fetch affects latency/availability; global public MCP limiter is process-local; provider account binding and idempotency must be proved through event handlers and final SQL definitions. Do not report these as verified exploits.

## Coverage and tests

Complete route-body reads: **20/41**. Explicit method exports catalogued in those files: **29** (21 admin + 8 here). Downstream verification remains partial.

No real Supabase account, session-expiry test, A/B RLS test, provider webhook or live sandbox run occurred. Offline cryptographic/helper tests are planned separately and must not be described as Supabase integration tests.

Resume: remaining 21 non-admin route bodies; first group artifacts, billing/checkout, byok/[...path], cache, canvas/cloud, chat/turns. Large chat route should be read in numbered ranges. Pending protocol helpers include developer-access-store, work-access, python-sandbox, paddle-pro, billing/server and diagnostic payload sources. Migrations completed remain 2/14; initial RPC partial.
