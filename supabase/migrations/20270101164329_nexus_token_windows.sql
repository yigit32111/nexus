set local lock_timeout='3s';

-- A fractional balance never opens an exhausted window or displays 100%
-- after a small debit. Round once per window, never once per provider call.
create function public.nexus_token_remaining(used bigint, capacity bigint)
returns numeric language sql immutable strict set search_path='' as $$
 select case when capacity<=0 or used>=capacity then 0 when used<=0 then 100
  else least(99.99,greatest(0.01,round(100.0*(capacity-used)/capacity,2))) end
$$;
revoke all on function public.nexus_token_remaining(bigint,bigint) from public,anon,authenticated;
grant execute on function public.nexus_token_remaining(bigint,bigint) to service_role;

-- Admission timestamps are not tokens. Planner, cache and retry overhead
-- remain covered by daily request controls. Count each logged answer once.
create or replace function public.nexus_chat_windows(p_user uuid)
returns jsonb language sql stable set search_path='' as $$
 with plan as (
  select coalesce(bool_or(s.offer='plus'),false) as plus,count(*)>0 as pro
  from public.nexus_billing_grants g join public.nexus_billing_subscriptions s on s.id=g.subscription
  where g.user_id=p_user and s.user_id=p_user and not g.refunded and g.starts_at<=now()
   and coalesce(g.ends_at,'infinity')>now() and s.status in ('active','cancelled') and coalesce(s.ends_at,'infinity')>now()
 ), caps as (
  select case when plus then 614400 when pro then 245760 else 122880 end as short_cap,
   case when plus then 11468800 when pro then 4300800 else 2867200 end as week_cap,
   case when user_requests<>100 then user_requests when plus then 400 when pro then 150 else user_requests end as daily_cap
  from plan cross join public.nexus_core_limits where id
 ), logs as (
  select created_at,greatest(0,prompt_tokens)::bigint as pin,greatest(0,completion_tokens)::bigint as pout
  from public.nexus_usage_logs where user_id=p_user and created_at>now()-interval '168 hours'
   and created_at<=now() and feature in ('chat','rag','live')
 ), tokens as (
  select coalesce(sum(pin+pout) filter(where created_at>now()-interval '5 hours'),0)::bigint as short_tokens,
   coalesce(sum(pin),0)::bigint as inputs,coalesce(sum(pout),0)::bigint as outputs,
   (min(created_at) filter(where created_at>now()-interval '5 hours' and pin+pout>0))+interval '5 hours' as next_five,
   (min(created_at) filter(where pin+pout>0))+interval '168 hours' as next_week
  from logs
 )
 select jsonb_build_object(
  'dailyCap',daily_cap,
  'day',public.nexus_left_pct(daily_cap-coalesce((select requests from public.nexus_core_daily where user_id=p_user and day=(now() at time zone 'UTC')::date),0),daily_cap),
  'five',public.nexus_token_remaining(short_tokens,short_cap),
  'week',public.nexus_token_remaining(inputs+outputs,week_cap),
  'nextFive',next_five,'nextWeek',next_week,
  'fiveTokens',short_tokens,'fiveMax',short_cap,'weekMax',week_cap,'input',inputs,'output',outputs)
 from caps cross join tokens
$$;
revoke all on function public.nexus_chat_windows(uuid) from public,anon,authenticated;
grant execute on function public.nexus_chat_windows(uuid) to service_role;
notify pgrst,'reload schema';
