-- The server checks NEXUS_ADMIN_USER_ID before using these service-only functions.
-- Keep the shared request/spending caps; never change another user's personal limits.
create function public.nexus_core_owner_chat_remaining(p_user uuid)
returns bigint language sql stable set search_path='' as $$
  select greatest(0,c.global_budget_microusd-coalesce(sum(d.reserved_microusd),0))::bigint
  from public.nexus_core_limits c left join public.nexus_core_daily d
    on d.day=(transaction_timestamp() at time zone 'UTC')::date
  where c.id=true and exists(select 1 from public.nexus_admin_model_access a where a.user_id=p_user)
  group by c.global_budget_microusd
$$;
create function public.nexus_core_owner_chat_reserve(p_user uuid,p_request uuid,p_cost bigint)
returns boolean language plpgsql set search_path='' as $$
declare cfg public.nexus_core_limits%rowtype;
  d date := (transaction_timestamp() at time zone 'UTC')::date;
  all_req bigint; all_cost bigint;
begin
  if p_user is null or p_cost is null or p_cost<0 or p_cost>100000000
     or (p_cost>0 and p_request is null)
     or not exists(select 1 from public.nexus_admin_model_access where user_id=p_user) then return false; end if;
  select * into cfg from public.nexus_core_limits where id=true for update;
  if not found then return false; end if;
  select coalesce(sum(requests),0),coalesce(sum(reserved_microusd),0) into all_req,all_cost
    from public.nexus_core_daily where day=d;
  if all_req>=cfg.global_requests or all_cost+p_cost>cfg.global_budget_microusd then return false; end if;
  insert into public.nexus_core_daily(day,user_id,requests,images,reserved_microusd)
    values(d,p_user,1,0,p_cost)
    on conflict(day,user_id) do update set requests=public.nexus_core_daily.requests+1,
      reserved_microusd=public.nexus_core_daily.reserved_microusd+excluded.reserved_microusd;
  if p_cost>0 then
    insert into public.nexus_core_chat_holds(id,user_id,day,amount) values(p_request,p_user,d,p_cost);
  end if;
  return true;
end $$;
revoke all on function public.nexus_core_owner_chat_remaining(uuid),public.nexus_core_owner_chat_reserve(uuid,uuid,bigint) from public,anon,authenticated;
grant execute on function public.nexus_core_owner_chat_remaining(uuid),public.nexus_core_owner_chat_reserve(uuid,uuid,bigint) to service_role;
