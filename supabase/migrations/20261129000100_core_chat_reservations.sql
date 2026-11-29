-- Track complimentary paid requests by ID so unused reservations can be released once.
create table public.nexus_core_chat_holds (
  id uuid primary key,
  user_id uuid not null,
  day date not null,
  amount bigint not null check(amount between 1 and 100000000),
  actual bigint check(actual >= 0)
);
alter table public.nexus_core_chat_holds enable row level security;
revoke all on public.nexus_core_chat_holds from public, anon, authenticated;
grant select, insert, update on public.nexus_core_chat_holds to service_role;

create function public.nexus_core_chat_reserve(p_user uuid, p_request uuid, p_amount bigint)
returns boolean language plpgsql set search_path = '' as $$
begin
  if p_request is null or p_amount is null or p_amount <= 0 then return false; end if;
  if not public.nexus_reserve_request(p_user,'chat',p_amount) then return false; end if;
  insert into public.nexus_core_chat_holds(id,user_id,day,amount)
  values(p_request,p_user,(transaction_timestamp() at time zone 'UTC')::date,p_amount);
  return true;
end $$;

create function public.nexus_core_chat_settle(p_request uuid,p_actual bigint)
returns void language plpgsql set search_path = '' as $$
declare h public.nexus_core_chat_holds%rowtype;
begin
  if p_actual is null or p_actual < 0 or p_actual > 1000000000000 then raise exception 'invalid usage'; end if;
  perform 1 from public.nexus_core_limits where id = true for update;
  select * into strict h from public.nexus_core_chat_holds where id=p_request for update;
  if h.actual is not null then
    if h.actual <> p_actual then raise exception 'settlement conflict'; end if;
    return;
  end if;
  update public.nexus_core_daily set reserved_microusd=reserved_microusd-h.amount+p_actual
    where day=h.day and user_id=h.user_id and reserved_microusd>=h.amount;
  if not found then raise exception 'missing reservation'; end if;
  update public.nexus_core_chat_holds set actual=p_actual where id=p_request;
end $$;

create function public.nexus_core_chat_remaining(p_user uuid)
returns bigint language sql stable set search_path = '' as $$
  select greatest(0,least(c.user_budget_microusd-coalesce(sum(d.reserved_microusd) filter (where d.user_id=p_user),0),
    c.global_budget_microusd-coalesce(sum(d.reserved_microusd),0)))::bigint
  from public.nexus_core_limits c left join public.nexus_core_daily d
    on d.day=(transaction_timestamp() at time zone 'UTC')::date
  where c.id=true group by c.user_budget_microusd,c.global_budget_microusd
$$;
revoke all on function public.nexus_core_chat_reserve(uuid,uuid,bigint), public.nexus_core_chat_settle(uuid,bigint), public.nexus_core_chat_remaining(uuid) from public, anon, authenticated;
grant execute on function public.nexus_core_chat_reserve(uuid,uuid,bigint), public.nexus_core_chat_settle(uuid,bigint), public.nexus_core_chat_remaining(uuid) to service_role;

-- Raise only the original defaults; preserve custom settings and global spending cap.
update public.nexus_core_limits set user_budget_microusd=500000 where id=true and user_budget_microusd=250000;
update public.nexus_core_limits set user_requests=100 where id=true and user_requests=50;
