-- Apply only after isolated database tests and owner review. No accounts are granted access.
begin;
create table public.nexus_gift_pro(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id),
 granted_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null,
 allowance bigint not null check(allowance in (500000,1000000,2000000)),
 revoked_at timestamptz,
 revoked_by uuid references auth.users(id),
 check(user_id<>granted_by),
 check(expires_at>created_at)
);
create index nexus_gift_pro_user on public.nexus_gift_pro(user_id,expires_at);
create table public.nexus_gift_pro_holds(
 request_id uuid primary key references public.nexus_core_chat_holds(id),
 gift_id uuid not null references public.nexus_gift_pro(id),
 amount bigint not null check(amount>0),
 actual bigint check(actual>=0)
);
create index nexus_gift_pro_hold_gift on public.nexus_gift_pro_holds(gift_id);
alter table public.nexus_gift_pro enable row level security;
alter table public.nexus_gift_pro_holds enable row level security;
revoke all on public.nexus_gift_pro,public.nexus_gift_pro_holds from public,anon,authenticated;
grant select,insert,update on public.nexus_gift_pro,public.nexus_gift_pro_holds to service_role;

create function public.nexus_gift_pro_status(p_user uuid) returns jsonb language sql stable set search_path='' as $$
 select coalesce((select jsonb_build_object('active',true,'expiresAt',g.expires_at,'remaining',greatest(0,g.allowance-coalesce((select sum(coalesce(h.actual,h.amount)) from public.nexus_gift_pro_holds h where h.gift_id=g.id),0)))
 from public.nexus_gift_pro g where g.user_id=p_user and g.revoked_at is null and g.expires_at>now()
 order by g.created_at desc,g.id desc limit 1),'{"active":false,"remaining":0,"expiresAt":null}'::jsonb)
$$;
-- Single active gift per user. Global quota lock serializes grant, revoke, reserve and settlement.
create function public.nexus_gift_pro_grant(p_owner uuid,p_user uuid,p_days integer,p_amount bigint) returns boolean language plpgsql set search_path='' as $$
begin
 if p_owner is null or p_user is null or p_owner=p_user or p_days is null or p_days not in (7,30) or p_amount is null or p_amount not in (500000,1000000,2000000) then return false; end if;
 perform 1 from public.nexus_core_limits where id=true for update;
 if not found then return false; end if;
 if not exists(select 1 from auth.users where id=p_user and deleted_at is null) or exists(select 1 from public.nexus_gift_pro where user_id=p_user and revoked_at is null and expires_at>now()) then return false; end if;
 insert into public.nexus_gift_pro(user_id,granted_by,expires_at,allowance) values(p_user,p_owner,now()+make_interval(days=>p_days),p_amount);
 return true;
end $$;
create function public.nexus_gift_pro_revoke(p_owner uuid,p_user uuid) returns boolean language plpgsql set search_path='' as $$
begin
 if p_owner is null or p_user is null or p_owner=p_user then return false; end if;
 perform 1 from public.nexus_core_limits where id=true for update;
 if not found then return false; end if;
 update public.nexus_gift_pro set revoked_at=now(),revoked_by=p_owner where user_id=p_user and revoked_at is null and expires_at>now();
 return found;
end $$;
-- Dedicated gift-only path: never creates an admin grant or modifies paid_enabled.
create function public.nexus_gift_pro_reserve(p_user uuid,p_request uuid,p_amount bigint) returns boolean language plpgsql set search_path='' as $$
declare
 cfg public.nexus_core_limits%rowtype;
 g public.nexus_gift_pro%rowtype;
 d date:=(transaction_timestamp() at time zone 'UTC')::date;
 own_req bigint; all_req bigint; own_cost bigint; all_cost bigint; committed bigint;
begin
 if p_user is null or p_request is null or p_amount is null or p_amount not between 1 and 500000 then return false; end if;
 select * into cfg from public.nexus_core_limits where id=true for update;
 if not found then return false; end if;
 select * into g from public.nexus_gift_pro where user_id=p_user and revoked_at is null and expires_at>now() order by created_at desc,id desc limit 1;
 if not found then return false; end if;
 select coalesce(sum(coalesce(actual,amount)),0) into committed from public.nexus_gift_pro_holds where gift_id=g.id;
 if committed+p_amount>g.allowance then return false; end if;
 select coalesce(sum(requests),0),coalesce(sum(requests) filter(where user_id=p_user),0),coalesce(sum(reserved_microusd),0),coalesce(sum(reserved_microusd) filter(where user_id=p_user),0)
 into all_req,own_req,all_cost,own_cost from public.nexus_core_daily where day=d;
 if own_req>=cfg.user_requests or all_req>=cfg.global_requests or own_cost+p_amount>cfg.user_budget_microusd or all_cost+p_amount>cfg.global_budget_microusd then return false; end if;
 insert into public.nexus_core_daily(day,user_id,requests,images,reserved_microusd) values(d,p_user,1,0,p_amount)
 on conflict(day,user_id) do update set requests=public.nexus_core_daily.requests+1,reserved_microusd=public.nexus_core_daily.reserved_microusd+excluded.reserved_microusd;
 insert into public.nexus_core_chat_holds(id,user_id,day,amount) values(p_request,p_user,d,p_amount);
 insert into public.nexus_gift_pro_holds(request_id,gift_id,amount) values(p_request,g.id,p_amount);
 return true;
end $$;
create function public.nexus_gift_pro_settle(p_request uuid,p_actual bigint) returns void language plpgsql set search_path='' as $$
declare h public.nexus_gift_pro_holds%rowtype;
begin
 if p_actual is null or p_actual<0 or p_actual>1000000000000 then raise exception 'invalid cost'; end if;
 perform 1 from public.nexus_core_limits where id=true for update;
 select * into strict h from public.nexus_gift_pro_holds where request_id=p_request for update;
 if h.actual is not null then
  if h.actual<>p_actual then raise exception 'settlement conflict'; end if;
  return;
 end if;
 perform public.nexus_core_chat_settle(p_request,p_actual);
 update public.nexus_gift_pro_holds set actual=p_actual where request_id=p_request;
end $$;
revoke all on function public.nexus_gift_pro_status(uuid),public.nexus_gift_pro_grant(uuid,uuid,integer,bigint),public.nexus_gift_pro_revoke(uuid,uuid),public.nexus_gift_pro_reserve(uuid,uuid,bigint),public.nexus_gift_pro_settle(uuid,bigint) from public,anon,authenticated;
grant execute on function public.nexus_gift_pro_status(uuid),public.nexus_gift_pro_grant(uuid,uuid,integer,bigint),public.nexus_gift_pro_revoke(uuid,uuid),public.nexus_gift_pro_reserve(uuid,uuid,bigint),public.nexus_gift_pro_settle(uuid,bigint) to service_role;
commit;
