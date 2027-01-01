set local lock_timeout='3s';

-- Chat admissions include planner and research requests. Keep only timestamps,
-- separate from content and from the immutable payment ledger.
create table public.nexus_chat_admissions (
 user_id uuid not null references auth.users(id) on delete cascade,
 admitted_at timestamptz not null default now()
);
alter table public.nexus_chat_admissions enable row level security;
revoke all on public.nexus_chat_admissions from public,anon,authenticated,service_role;
grant select,insert,delete on public.nexus_chat_admissions to service_role;
create index nexus_chat_admissions_window on public.nexus_chat_admissions(user_id,admitted_at);
create index nexus_billing_holds_window on public.nexus_billing_holds(user_id,created_at);

-- A percentage is zero only on exhaustion. Partial use never displays 100%.
create function public.nexus_left_pct(available bigint, capacity bigint)
returns numeric language sql immutable strict set search_path='' as $$
 select case when capacity<=0 then null when available<=0 then 0
  when available>=capacity then 100 else greatest(0.1,trunc(100.0*available/capacity,1)) end
$$;

-- Rolling windows. Token totals are an admission signal from completed logs,
-- never a financial debit. Parallel requests still need atomic request slots.
create function public.nexus_chat_windows(p_user uuid)
returns jsonb language sql stable set search_path='' as $$
 with plan as (
  select coalesce(bool_or(s.offer='plus'),false) as plus,count(*)>0 as pro
  from public.nexus_billing_grants g join public.nexus_billing_subscriptions s on s.id=g.subscription
  where g.user_id=p_user and s.user_id=p_user and not g.refunded and g.starts_at<=now()
   and coalesce(g.ends_at,'infinity')>now() and s.status in ('active','cancelled') and coalesce(s.ends_at,'infinity')>now()
 ), caps as (
  select case when plus then 150 when pro then 60 else 30 end as short_cap,
   case when plus then 2800 when pro then 1050 else 700 end as week_cap,
   case when user_requests<>100 then user_requests when plus then 400 when pro then 150 else user_requests end as daily_cap
  from plan cross join public.nexus_core_limits where id
 ), calls as (
  select count(*) filter(where admitted_at>now()-interval '5 hours') as short_count,count(*) as week_count
  from public.nexus_chat_admissions where user_id=p_user and admitted_at>now()-interval '168 hours'
 ), logs as (
  select created_at,greatest(0,prompt_tokens)::bigint as pin,greatest(0,completion_tokens)::bigint as pout
  from public.nexus_usage_logs where user_id=p_user and created_at>now()-interval '168 hours'
   and feature in ('chat','rag','live','planner')
 ), tokens as (
  select coalesce(sum(pin+pout) filter(where created_at>now()-interval '5 hours'),0)::bigint as short_tokens,
   coalesce(sum(pin),0)::bigint as inputs,coalesce(sum(pout),0)::bigint as outputs from logs
 )
 select jsonb_build_object(
  'dailyCap',daily_cap,
  'day',public.nexus_left_pct(daily_cap-coalesce((select requests from public.nexus_core_daily where user_id=p_user and day=(now() at time zone 'UTC')::date),0),daily_cap),
  'five',public.nexus_left_pct(short_cap*4096-greatest(short_tokens,short_count*4096),short_cap*4096),
  'week',public.nexus_left_pct(week_cap*4096-greatest(inputs+outputs,week_count*4096),week_cap*4096),
  'fiveTokens',short_tokens,'fiveMax',short_cap*4096,'weekMax',week_cap*4096,'input',inputs,'output',outputs)
 from caps cross join calls cross join tokens
$$;
revoke all on function public.nexus_chat_windows(uuid),public.nexus_left_pct(bigint,bigint) from public,anon,authenticated;
grant execute on function public.nexus_chat_windows(uuid),public.nexus_left_pct(bigint,bigint) to service_role;

-- Subscription usage is allocated before extra packs. Pending calls count at
-- the quoted ceiling, settled calls at the verified charge up to that ceiling.
create or replace function public.nexus_billing_balance(p_user uuid)
returns jsonb language sql stable set search_path='' as $$
 with valid as (
  select g.* from public.nexus_billing_grants g left join public.nexus_billing_subscriptions s on s.id=g.subscription
  where g.user_id=p_user and not g.refunded and g.starts_at<=now() and coalesce(g.ends_at,'infinity')>now()
  and (g.subscription is null or (s.user_id=p_user and s.status in ('active','cancelled') and coalesce(s.ends_at,'infinity')>now()))
 ), balance as (
  select count(*) filter(where subscription is not null)>0 as pro,
   coalesce(sum(amount) filter(where subscription is not null),0)::bigint as allowance,
   coalesce(sum(greatest(0,amount-held-spent)) filter(where subscription is not null),0)::bigint as monthly,
   coalesce(sum(amount) filter(where subscription is null),0)::bigint as pack,
   coalesce(sum(greatest(0,amount-held-spent)) filter(where subscription is null),0)::bigint as extra
  from valid
 ), charges as (
  select h.created_at,least(coalesce(h.actual,h.amount),sum(p.amount)) as debit
  from public.nexus_billing_holds h join public.nexus_billing_parts p on p.request_id=h.id
  join public.nexus_billing_grants g on g.source=p.source
  where h.user_id=p_user and g.user_id=p_user and g.subscription is not null and h.created_at>now()-interval '168 hours'
  group by h.id
 ), spent as (
  select coalesce(sum(debit) filter(where created_at>now()-interval '5 hours'),0)::bigint as recent,
   coalesce(sum(debit),0)::bigint as weekly from charges
 ), wallet as (
  select *,greatest(0,allowance/50-recent) as short_left,greatest(0,allowance/4-weekly) as week_left
  from balance cross join spent
 )
 select jsonb_build_object('pro',pro,'monthlyAllowance',allowance,'monthly',monthly,'extra',extra,
  'spendable',least(monthly,short_left,week_left),
  'pending',(select coalesce(sum(amount),0) from public.nexus_billing_holds where user_id=p_user and actual is null),
  'limits',public.nexus_chat_windows(p_user)||jsonb_build_object(
   'paidFive',public.nexus_left_pct(short_left,allowance/50),'paidWeek',public.nexus_left_pct(week_left,allowance/4),
   'month',public.nexus_left_pct(monthly,allowance),'pack',public.nexus_left_pct(extra,pack)))
 from wallet
$$;
revoke all on function public.nexus_billing_balance(uuid) from public,anon,authenticated;
grant execute on function public.nexus_billing_balance(uuid) to service_role;

CREATE OR REPLACE FUNCTION public.nexus_reserve_request(p_user uuid, p_feature text, p_cost bigint)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  cfg public.nexus_core_limits%rowtype;
  d date := (transaction_timestamp() at time zone 'UTC')::date;
  own_req bigint; own_img bigint; own_cost bigint;
  all_req bigint; all_img bigint; all_cost bigint;
  img integer; windows jsonb;
begin
  if p_user is null or p_feature not in ('chat','image') or p_cost is null or p_cost < 0 or p_cost > 100000000 then
    return false;
  end if;

  img := case when p_feature = 'image' then 1 else 0 end;
  select * into cfg from public.nexus_core_limits where id = true for update;
  if not found then return false; end if;

  if p_cost > 0 and not cfg.paid_enabled and (
    p_feature is distinct from 'chat' or not exists (
      select 1 from public.nexus_admin_model_access where user_id = p_user
    )
  ) then return false; end if;

  select coalesce(sum(requests),0), coalesce(sum(images),0), coalesce(sum(reserved_microusd),0),
         coalesce(sum(requests) filter(where user_id = p_user),0),
         coalesce(sum(images) filter(where user_id = p_user),0),
         coalesce(sum(reserved_microusd) filter(where user_id = p_user),0)
  into all_req, all_img, all_cost, own_req, own_img, own_cost
  from public.nexus_core_daily where day = d;

  if p_feature='chat' then
    windows:=public.nexus_chat_windows(p_user);
    if windows is null or (windows->>'five')::numeric<=0 or (windows->>'week')::numeric<=0 then return false; end if;
  end if;
  if own_req >= coalesce((windows->>'dailyCap')::integer,cfg.user_requests) or all_req >= cfg.global_requests
     or own_img + img > cfg.user_images or all_img + img > cfg.global_images
     or own_cost + p_cost > cfg.user_budget_microusd or all_cost + p_cost > cfg.global_budget_microusd then
    return false;
  end if;

  if p_feature='chat' then
    delete from public.nexus_chat_admissions where user_id=p_user and admitted_at<=now()-interval '168 hours';
    insert into public.nexus_chat_admissions(user_id) values(p_user);
  end if;
  insert into public.nexus_core_daily(day,user_id,requests,images,reserved_microusd)
  values(d,p_user,1,img,p_cost)
  on conflict(day,user_id) do update
  set requests = public.nexus_core_daily.requests + 1,
      images = public.nexus_core_daily.images + excluded.images,
      reserved_microusd = public.nexus_core_daily.reserved_microusd + excluded.reserved_microusd;
  return true;
end;
$function$;
revoke all on function public.nexus_reserve_request(uuid, text, bigint) from public,anon,authenticated,service_role;
grant execute on function public.nexus_reserve_request(uuid, text, bigint) to service_role;

create or replace function public.nexus_billing_reserve(p_user uuid,p_request uuid,p_model text,p_amount bigint,p_extra boolean)
returns boolean language plpgsql set search_path=public as $$
declare b jsonb; grant_row record; remaining bigint:=p_amount; portion bigint;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
 -- Unknown provider costs remain held until a verified settlement.
 b:=nexus_billing_balance(p_user);
 if p_amount is null or p_amount not between 1 and 5000000 or (not (b->>'pro')::boolean and p_extra is not true)
 -- Never redirect monthly usage to a pack merely because a short window is full.
 or (b->>'spendable')::bigint < least(p_amount,(b->>'monthly')::bigint)
 or (b->>'monthly')::bigint + (case when p_extra then (b->>'extra')::bigint else 0 end) < p_amount then return false; end if;
 if not public.nexus_reserve_request(p_user,'chat',p_amount) then return false; end if;
 insert into nexus_billing_holds(id,user_id,model,amount) values(p_request,p_user,p_model,p_amount);
 for grant_row in select g.* from nexus_billing_grants g left join nexus_billing_subscriptions s on s.id=g.subscription
 where g.user_id=p_user and not g.refunded and g.starts_at<=now() and coalesce(g.ends_at,'infinity')>now()
 and ((p_extra and g.subscription is null) or (s.status in ('active','cancelled') and coalesce(s.ends_at,'infinity')>now()))
 order by g.ends_at asc nulls last,g.source for update of g loop
 portion:=least(remaining,greatest(0,grant_row.amount-grant_row.held-grant_row.spent));
 if portion>0 then
 insert into nexus_billing_parts values(p_request,grant_row.source,portion);
 update nexus_billing_grants set held=held+portion where source=grant_row.source;
 remaining:=remaining-portion;
 end if;
 exit when remaining=0;
 end loop;
 if remaining<>0 then raise exception 'reservation changed'; end if;
 return true;
end $$;
revoke all on function public.nexus_billing_reserve(uuid,uuid,text,bigint,boolean) from public,anon,authenticated;
grant execute on function public.nexus_billing_reserve(uuid,uuid,text,bigint,boolean) to service_role;


notify pgrst,'reload schema';
