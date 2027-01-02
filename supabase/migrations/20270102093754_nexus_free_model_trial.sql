set local lock_timeout='3s';
-- New admissions only. No historical token or request logs are imported.
create table public.nexus_free_trials (
 user_id uuid not null references auth.users(id) on delete cascade,
 request_id uuid not null,
 slot smallint not null check (slot between 1 and 5),
 primary key(user_id,request_id),
 unique(user_id,slot)
);
alter table public.nexus_free_trials enable row level security;
revoke all on public.nexus_free_trials from public,anon,authenticated,service_role;
grant select,insert,delete on public.nexus_free_trials to service_role;

-- A null request only reads the remaining count. -2 means an active plan,
-- -1 means a refused sixth request, 0 is the last admitted request.
create function public.nexus_free_trial(p_user uuid,p_request uuid,p_gifts boolean)
returns integer language plpgsql security invoker set search_path='' as $$
declare free_slot integer;
begin
 if p_user is null then raise exception 'missing account'; end if;
 if exists (
   select 1 from public.nexus_billing_grants g join public.nexus_billing_subscriptions s on s.id=g.subscription
   where g.user_id=p_user and s.user_id=p_user and not g.refunded and g.starts_at<=now()
   and coalesce(g.ends_at,'infinity')>now() and s.status in ('active','cancelled') and coalesce(s.ends_at,'infinity')>now()
 ) or (p_gifts and (public.nexus_gift_pro_status(p_user)->>'active')::boolean) then return -2; end if;
 if p_request is not null then
   perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text,501));
   if not exists(select 1 from public.nexus_free_trials where user_id=p_user and request_id=p_request) then
     select s into free_slot from pg_catalog.generate_series(1,5) as s
       where not exists(select 1 from public.nexus_free_trials t where t.user_id=p_user and t.slot=s)
       order by s limit 1;
     if free_slot is null then return -1; end if;
     insert into public.nexus_free_trials(user_id,request_id,slot) values(p_user,p_request,free_slot);
   end if;
 end if;
 return 5-(select count(*)::integer from public.nexus_free_trials where user_id=p_user);
end $$;
revoke all on function public.nexus_free_trial(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.nexus_free_trial(uuid,uuid,boolean) to service_role;

-- Preserve daily, global, cost and image safeguards. Rolling token windows
-- apply to subscriptions. A pre-release free user's logs cannot consume a trial.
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
    if windows is null then return false; end if;
    if ((windows->>'five')::numeric<=0 or (windows->>'week')::numeric<=0)
       and (p_cost>0 or not exists(select from public.nexus_free_trials where user_id=p_user)
            or public.nexus_free_trial(p_user,null,true)=-2) then return false; end if;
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
notify pgrst,'reload schema';
