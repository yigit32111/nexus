# NEXUS subscriptions and billing

NEXUS Auto remains free. Pro costs USD 4.99/month and includes USD 2 in model usage; Pro Plus costs USD 9.99/month and includes USD 5 in model usage. An extra credit purchase provides USD 1.50 in model balance for USD 2.99. Prices and model allowances are defined in lib/billing/offers.ts. These are retail prices and cost budgets. Actual net revenue depends on exchange rates, transaction expenses and taxes.

## Rolling usage limits

Chat admissions and recorded input plus output tokens count over the last 5 and 168 hours. The larger consumption percentage determines remaining chat capacity. The initial token allowance equals 4,096 times the request allowance. Each window measures cumulative tokens, without rounding each response up to a full block. Planner and research calls can use more than one request. The daily cap resets at midnight UTC. A custom user_requests setting different from 100 overrides the plan defaults.

| Plan | 5-hour requests | Weekly requests | 5-hour tokens | Weekly tokens |
| --- | ---: | ---: | ---: | ---: |
| Free | 30 | 700 | 122,880 | 2,867,200 |
| Pro | 60 | 1,050 | 245,760 | 4,300,800 |
| Pro Plus | 150 | 2,800 | 614,400 | 11,468,800 |

Token totals use existing account logs (including estimates) and apply at the next admission. In-flight completions can cross a token threshold. Missing telemetry can undercount tokens. Request slots and monetary reservations are atomic. Admissions start at migration time and expire independently. Previous token logs still count. Owner access and gift reservations keep their separate rules.

Paid subscription calls also have rolling ceilings of 2% and 25% of the current monthly allowance. The routing quote reserves input and output at model rates. Verified settlement replaces that quote once. Missing costs stay held. The short cap never causes early pack spending. Extra credit still requires explicit consent. Public wallet payloads expose percentages, token counters and status flags. Historical per-call cost analytics remain separate.

Run tests/usage-windows.sql only against an isolated Virginia fixture. Apply the usage windows migration before deploying the web client. Retail prices are integer cents and require matching USD products. The sandbox owner checkout remains isolated.

## Paddle Sandbox

The primary owner can open a test checkout on `/plans`. Set `NEXT_PUBLIC_PADDLE_ENVIRONMENT=sandbox`, a sandbox `NEXT_PUBLIC_PADDLE_CLIENT_TOKEN` beginning with `test_`, and one sandbox `NEXT_PUBLIC_PADDLE_PRICE_ID` beginning with `pri_`. Keep `PADDLE_API_KEY` and `PADDLE_WEBHOOK_SECRET` on the server. The key needs transaction read and write permissions. Configure a default payment link in the sandbox and point transaction.completed notifications at `/api/billing/webhook` on the app origin.

Open the test as the primary owner and use Paddle's test checkout. Check for server confirmation on the page and a matching verified event in the server logs. The browser callback only requests verification. The server checks the transaction, price, quantity and owner binding. Signed sandbox events have no effect on the live billing tables. The sandbox price has no mapping to paid offers.

## Paddle Pro launch

Keep new sales disabled until the authorized seller completes the [Paddle go-live checklist](https://developer.paddle.com/build/go-live-checklist/). Use a separate verified live account, approved domain, default payment link to the plans page and live notification destination. Never copy sandbox credentials or bind the sandbox to the production ledger.

1. Verify that the existing Supabase billing migration is installed, the billing environment is live or unbound, and the paid catalog, budget and paid model switch are configured. A database bound to test is incompatible.
2. Configure a monthly USD 4.99 Pro price with quantity fixed to one, no trial, discounts, automatic currency conversion or price overrides. Set PADDLE_PRICE_PRO, a stable independent PADDLE_BINDING_SECRET (at least 32 random bytes), PADDLE_API_KEY with price read, transaction read/write and subscription read permissions, and PADDLE_WEBHOOK_SECRET for this destination. Keep the binding secret stable for the lifetime of subscriptions.
3. Set NEXT_PUBLIC_PADDLE_ENVIRONMENT=production, NEXT_PUBLIC_PADDLE_CLIENT_TOKEN to the live client token and NEXUS_BILLING_MODE=live. Leave PADDLE_CHECKOUT_ENABLED=false. Subscribe /api/billing/webhook to transaction.completed, subscription.created, subscription.activated, subscription.updated, subscription.canceled, subscription.paused, subscription.resumed, subscription.past_due, adjustment.created and adjustment.updated.
4. Validate the account, portal access, webhook delivery and Supabase permissions before enabling PADDLE_CHECKOUT_ENABLED=true. Disable this switch to stop new sales while processing existing subscriptions. Configure Pro Plus separately at USD 9.99/month with its own price ID and switch. Leave all sales switches off during rollout.

### Optional extra credit for Free and subscribed accounts

Run the legacy ledger suite on a disposable database first. Apply migration `20261227150405_free_extra_credits_and_monthly_allowance.sql` (the equivalent standalone setup is `supabase/setup/free-extra-v1.sql`) and run `tests/free-extra.sql` on a fresh fixture. Install the reservation function before offering packs. Keep both checkout switches off during rollout. Verify refunds, replay and daily caps before approving sales.

Configure PADDLE_PRICE_EXTRA as a separate one-time USD 2.99 tax-inclusive price with quantity fixed at one, no discounts, trial, overrides or currency conversion. Keep that ID and the binding secret for refund processing. New Paddle packs require both PADDLE_CHECKOUT_ENABLED and PADDLE_EXTRA_CHECKOUT_ENABLED to be true. The latter defaults to off. The owner sandbox checkout does not grant real credits.

One purchase adds USD 1.50 without changing the plan. Free accounts must explicitly allow extra spending in chat. Daily limits and paid model availability still apply. Unspent packs remain usable after subscription expiry.

Each completed initial or renewal transaction funds one monthly grant. Current Paddle subscription status controls eligibility. Scheduled cancellation leaves access through the paid period. Approve refunds in Paddle. Approved adjustments reduce the corresponding grant using the remaining transaction total. A refund does not cancel future renewals. Inspect failed webhook deliveries and replay after correcting the cause. The checkout callback alone never grants access.

## Lemon Squeezy test store setup

1. For testing, apply 20261128000100_nexus_billing.sql on top of the existing NEXUS migrations in a separate Supabase project. On first use, the billing database is bound to either the test or live environment.
2. Set the Lemon Squeezy store currency to USD. Create one fixed-price monthly subscription variant each for Pro and Pro Plus, and a one-time payment variant for extra credits. Match variant prices to NEXUS. Disable coupons, free trials, quantity selection and mid-cycle plan changes. To change plans, cancel the existing subscription at the end of the billing period and purchase a new plan.
3. Configure NEXUS_BILLING_MODE=test, LEMON_STORE_ID, LEMON_API_KEY, LEMON_WEBHOOK_SECRET, LEMON_VARIANT_PRO, LEMON_VARIANT_PLUS and LEMON_VARIANT_EXTRA on the server. Each variant must be distinct. Keys remain on the server.
4. The store webhook URL is the /api/billing/webhook path on the application's domain. Enable subscription lifecycle events, subscription_payment_success, subscription_payment_recovered, subscription_payment_refunded, order_created and order_refunded.
5. Make a test purchase through /plans. Refresh the page after the first post-payment notification has been processed. Verify initial invoices, renewals, cancellations, refunds, duplicate notifications and invoices arriving before subscriptions in the test store. Pending webhook deliveries can be resent from the store. Real paid model calls are disabled in test mode.

## Live environment and limits

An approved live store, a separate live Supabase database, live API/webhook keys and live variant IDs are required. Billing can be enabled when NEXUS_BILLING_MODE=live and nexus_core_limits.paid_enabled is enabled. The paid chat catalog contains up to 100 verified models. The optional NEXUS_PRO_MODELS variable is a comma-separated allowlist; when defined, the catalog is restricted to that list. The catalog must contain a verified text model with readable pricing. Merchant payouts are managed through the administrator portal. Users access the subscription and invoice portal from /plans.

Daily user and system request and dollar limits are stored in the nexus_core_limits table. Default safeguards are 100 requests per Free account, 150 per Pro account, 400 per Pro Plus account and 500 system-wide requests per day, with daily reservation budgets of USD 0.50 and USD 2 respectively. Day boundaries are calculated in UTC. Daily limits track the upper cost estimate for pending calls and actual cost for completed, verified calls. Daily reservations from the previous version are not retroactively changed. Model costs for Free and Pro Auto calls are zero. Paid models support text/PDF, with output limits of 1,024 or 4,096 tokens depending on the thinking profile. NEXUS Auto selects one model from up to 100 zero-priced chat models in the current catalog based on context, difficulty and length; it never automatically switches to a paid model. A 429 response may trigger a temporary cooldown for the free pool. The primary administrator (NEXUS_ADMIN_USER_ID and database access permission are verified together) is exempt from personal daily chat request/budget quotas; system-wide limits of 500 requests and USD 2, provider limits and technical safeguards still apply. Other accounts' quotas remain unchanged.

Subscription invoices and one-time orders are separate balance records. Purchase verification and reservations are server-side only. Monthly allowances take priority. Purchased extra allowances may be used when the user approves them in chat. Extra balances are not automatically topped up by charging a card. A canceled subscription remains usable until the end of the paid period. A full refund revokes the corresponding allowance; a partial refund reduces it proportionally.

If the provider cost of a request cannot be verified, the amount remains pending. On the next paid request, an unresolved reservation older than 24 hours is returned to the user, and the business absorbs the uncertain provider cost. If the cost reported by the model exceeds the amount reserved for the user, the business also covers the difference. For reconciliation, nexus_billing_holds records can be reviewed alongside OpenRouter usage logs.

## Gift Pro (separate business budget)

Isolated PostgreSQL and application tests must pass before setup. `supabase/setup/gift-pro-v1.sql` installs only the separate gift tables and functions; it does not assign any subscription. The feature is disabled by default. Once the responsible business administrator has verified provider spending authorization and limits, it can be enabled with `NEXUS_GIFT_PRO_ENABLED=true`. It cannot be used in the test billing environment. In Admin Center > Gift Pro, the primary administrator selects the target UUID, a duration of 7 or 30 days and a total budget of USD 0.50 / 1 / 2, then explicitly confirms. Active gifts cannot be stacked; revocation stops subsequent reservations but cannot undo in-flight calls. Daily user and system quotas remain unchanged. Gift budgets are separate from subscription and payment balances; they do not create a payment invoice or administrator privileges. Uncertain costs remain reserved; if the actual provider cost exceeds the reservation, the business covers the difference and the remaining gift budget is reduced as far as zero.
