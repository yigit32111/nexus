begin;

create table public.nexus_admin_model_access (
  user_id uuid primary key references auth.users(id) on delete cascade
);

alter table public.nexus_admin_model_access enable row level security;
revoke all on public.nexus_admin_model_access from public, anon, authenticated;
grant select on public.nexus_admin_model_access to service_role;

create or replace function public.nexus_reserve_request(p_user uuid, p_feature text, p_cost bigint)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  cfg public.nexus_core_limits%rowtype;
  d date := (transaction_timestamp() at time zone 'UTC')::date;
  own_req bigint; own_img bigint; own_cost bigint;
  all_req bigint; all_img bigint; all_cost bigint;
  img integer;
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

  if own_req >= cfg.user_requests or all_req >= cfg.global_requests
     or own_img + img > cfg.user_images or all_img + img > cfg.global_images
     or own_cost + p_cost > cfg.user_budget_microusd or all_cost + p_cost > cfg.global_budget_microusd then
    return false;
  end if;

  insert into public.nexus_core_daily(day,user_id,requests,images,reserved_microusd)
  values(d,p_user,1,img,p_cost)
  on conflict(day,user_id) do update
  set requests = public.nexus_core_daily.requests + 1,
      images = public.nexus_core_daily.images + excluded.images,
      reserved_microusd = public.nexus_core_daily.reserved_microusd + excluded.reserved_microusd;
  return true;
end;
$$;

revoke all on function public.nexus_reserve_request(uuid,text,bigint) from public, anon, authenticated;
grant execute on function public.nexus_reserve_request(uuid,text,bigint) to service_role;

commit;
