# TASK-002 / Batch 09 - Images, models, research and status

Date: 2027-01-01. Source SHA: `da28fe8dffa489dd8d46340589dceefeadcee93b`.
Eight complete files: seven routes and image-storage helper. No provider/storage/database requests were issued.

| File under app/api | Export / line | Authentication / role | Ownership and database boundary |
| --- | --- | --- | --- |
| `image/assets/[id]/route.ts` | GET L11 | Feature flag, getUser with error handling L12-17; image-history rollout/non-anonymous policy | Asset UUID validated L18; loadGeneratedImage receives verified user.id L20, not an account from URL. Missing/unauthorized/rate-limited cases return generic 404. Helper below supplies explicit owner predicate. |
| `image/edit/route.ts` | POST L19 | getCoreAdmin + primary owner L20-21; exact origin L22 | Processes bounded caller-supplied edit payload. Budget and usage logs receive verified user.id, including exception logging. No route-level persisted asset selector. Provider/key/quota helper correctness remains downstream scope. |
| `image/generate/route.ts` | POST L27 | getCoreAdmin + primary owner L28-29; exact origin L30; persistence additionally matches image account header L31-32 | imagePersistenceOps receives user.id L45; asset/operation IDs server-generated. Budget and all usage-log paths bind user.id. Optional ownerImageQuotaDisabled is an explicit existing owner quota policy, not a newly introduced authorization bypass. |
| `image/route.ts` | POST L4 | Intentionally no auth | Retired endpoint returns fixed 410; no body, credentials, data access or upstream call. An unauthenticated retired endpoint is not an exposed image operation. |
| `models/route.ts` | GET L11 | getUser error/user L13-15 | Per-request billing reader and giftStatus use user.id L21-25; admin entitlement determined server-side. Returns own wallet/account and shared catalogue. Billing implementation still requires downstream owner checks/caching review. |
| `research/route.ts` | POST L20 | getUser error/user L22; Work entitlement L23; matchesChatOwner L25 | Quota, gatherEvidence and expansion reservations use verified account. No direct persisted-resource query in route. Public-topic/sensitive-memory checks before outbound research. Research transport/SSRF/caching are additional dependencies, not certified by this read. |
| `status/route.ts` | GET L14 | getUser error/user L16-24 | balance/gift calls use verified user.id; admin/owner flags computed server-side. Returns own wallet and feature flags, no secret values. createRequestBillingReader semantics pending full audit. |

## Image storage helper (complete)

`lib/providers/image-storage.ts`:

- L1 server-only. L14-15 imagePersistenceOps refuses disabled storage/non-primary owner; privileged RPC arguments pin p_user=verifiedOwnerId L22-24.
- L25-29 upload constructs account-specific path, validates image, and uses upsert:false. createAdminClient usages L17 and L28.
- L33-48 loadGeneratedImage repeats history policy, builds bounded no-store/no-redirect fetch client L36, queries stored asset by user_id AND id AND state L39, then delegates download to readPrivateImage. No public/signed URL is returned by this helper.
- `readPrivateImage` and imageAssetPath still require review to prove returned-row validation and path construction; the explicit SQL predicate alone is not a complete end-to-end proof.

## Classification and progress

No confirmed cross-account exploit. Potential risks remain in unreviewed helpers, effective DB/storage grants, and deployment configuration. Source controls are NOT runtime tests.

Route-body coverage: **40/41**. Explicit HTTP exports catalogued: **60**. The remaining route is `app/api/chat/route.ts`; do not mark 41/41 until all numbered ranges have been read. SQL file coverage remains 10/14, with the initial RPC file partially read.

Runtime tests here: none. No application source, credentials, migrations, main or production resources changed.

Resume: large chat route and its security-critical owner-bound read helpers; offline Memory/Canvas/image boundary tests; unfinished migrations (initial table/RLS, initial RPC, BYOK and global-cache). Keep delegated-helper limitations visible in the final report.
