# TASK-002 / Batch 12 - Owner-bound helper closure

Date: 2027-01-01. Source SHA: `da28fe8dffa489dd8d46340589dceefeadcee93b`.
Eight complete files inspected. Static findings only; the 32 offline results remain specifically Memory/Canvas, not these new helpers.

| File | Source evidence | Boundary reviewed |
| --- | --- | --- |
| `lib/chat/context-loader.ts` | L34-53 | Requires nonempty verified userId. Gem docs filter user_id and gem_id; project filters id AND user_id; history filters user_id and project/null-project scope and excludes current chat. Session/RLS client supplied by validated chat input. Every read has bounded deadline even if transport ignores abort. No body-supplied account substitutes for userId. |
| `lib/chat/memory-service.ts` | L13-35, L39-66 | cloudRecall privileged SELECT filters user_id=user.id and fails empty on error/abort. Consent read uses session client, explicit user filter AND checks returned data.user_id matches. hybridRecall requires data.account===user.id before using saved memory; reserve callback binds user.id. |
| `lib/ai/byok/store.ts` | L10-12, L22-30, L39-49 | Privileged database helper has bounded/no-store transport. connections(db,user) explicitly filters user_id, closing the pending API rows.find ownership dependency. readCredential joins connection and filters connection_id, user_id AND revision before decrypting. safeRow reconstructs response without credential envelope/key. Audit inserts supplied verified uid and suppresses underlying exceptions. |
| `lib/ai/byok/vault.ts` | L7-14, L18-35 | Keyring is read at call time. AES-256-GCM uses random 12-byte nonce and 16-byte tag; authenticated associated data includes fixed domain, key version, user_id, provider and connection ID. Moving an envelope across accounts/connections changes AAD and should fail authentication. This source property has NOT been executed as a cryptographic test in this audit. Module has a server-module comment, not its own server-only import; callers' server-only boundaries remain important. |
| `lib/providers/image-read-flow.ts` | L9-23 | Validates account/asset IDs, constructs path, rejects returned row with wrong user_id/id/state/size before download, checks downloaded length and JPEG markers. Defense in depth beyond the SQL owner predicate. |
| `lib/providers/image-assets.ts` | L5-18, L25-31 | Only UUID/UUID.jpg paths; no caller path components or public storage URL. History rollout requires valid verified identity and non-anonymous status; account header matches exactly. JPEG marker validation is not a full image-decoder security proof. |
| `lib/billing/work-access.ts` | L7-15 | Accepts verified caller ID, grants Work to server allowlisted admins or actual pro wallet/active gift. Empty ID denies, wallet errors become null. No client plan/role metadata accepted. balance() internals remain a pending billing dependency. |
| `lib/chat/server/persistence.ts` | L22-35 | Usage log takes requestId and user from validated ChatInput, not arbitrary request-body scope. Logs user_id=user.id; provider-generation fields separately gated. This closes the direct chat usage call path, not every project-wide writeUsageLog caller. |

## Classification

No confirmed cross-account bypass. Important reviewed protections now traced beyond routes: account-scoped chat/Gem/project/history reads, persisted consent ownership, BYOK connection and credential ownership/revision join, image row ownership validation before download, and server-derived usage identity.

Remaining: final SQL/RLS/storage exposure reconciliation; billing and personal inference/reservation chains; shared caches; other server/page/browser DB surfaces outside the 41 API routes. The global service-role call-site inventory remains incomplete and must not be described as exhaustive.

No code changes, DB/provider calls or new runtime tests in this batch. Route catalogue remains 41/41 and 61 explicit exports. Migration coverage remains 10/14. Next: unfinished BYOK/cache migrations and initial schema/RPC definitions; retain the completed migration set rather than repeating it.
