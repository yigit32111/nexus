-- Read-only internal ledger audit; never use these counts to infer upstream charges.
-- No account identifiers, message contents, or payment details are returned.
with core as (
 select h.id,h.user_id,h.actual,h.amount,b.id as wallet_id,b.user_id as wallet_user,b.actual as wallet_actual,
 g.request_id as gift_id,g.actual as gift_actual,u.id as log_id,u.user_id as log_user,u.cost_microusd as logged_cost
 from public.nexus_core_chat_holds h
 left join public.nexus_billing_holds b on b.id=h.id
 left join public.nexus_gift_pro_holds g on g.request_id=h.id
 left join public.nexus_usage_logs u on u.id=h.id
)
select
 count(*) as tracked_core,
 count(*) filter(where actual is null) as pending_core,
 count(*) filter(where wallet_id is not null and (wallet_user is distinct from user_id or wallet_actual is distinct from actual)) as wallet_conflicts,
 count(*) filter(where gift_id is not null and gift_actual is distinct from actual) as gift_conflicts,
 count(*) filter(where wallet_id is not null and gift_id is not null) as dual_funding_records,
 count(*) filter(where log_id is not null and log_user is distinct from user_id) as usage_owner_conflicts,
 count(*) filter(where log_id is not null and log_user=user_id and logged_cost is not null and actual is not null and logged_cost<>actual) as known_cost_conflicts,
 count(*) filter(where actual is null and log_user=user_id and logged_cost is not null) as pending_with_logged_cost,
 count(*) filter(where log_id is null) as missing_correlated_usage,
 (select count(*) from public.nexus_billing_holds b where not exists(select 1 from public.nexus_core_chat_holds h where h.id=b.id)) as legacy_or_untracked_wallet,
 (select count(*) from public.nexus_billing_holds where actual is null and created_at<now()-interval '24 hours') as stale_wallet
from core;
