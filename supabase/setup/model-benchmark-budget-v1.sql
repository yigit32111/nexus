-- Draft for isolated CI; NOT applied to production. No grant or account is created here.
-- One non-renewing benchmark campaign per owner, hard application reservation limit $0.30.
begin;
create table public.nexus_benchmark_grant_v1(
 owner_id uuid primary key references auth.users(id),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null,
 revoked_at timestamptz,
 blocked boolean not null default false,
 check(expires_at>created_at and expires_at<=created_at+interval '15 minutes')
);
create table public.nexus_benchmark_hold_v1(
 request_id uuid primary key,
 owner_id uuid not null references public.nexus_benchmark_grant_v1(owner_id),
 case_id text not null check(case_id ~ '^(chat|math|logic|code|context|instruction)-[1-4]$'),
 reserved_microusd bigint not null check(reserved_microusd between 1 and 300000),
 actual_microusd bigint check(actual_microusd between 0 and 1000000000000),
 created_at timestamptz not null default now(),
 unique(owner_id,case_id)
);
alter table public.nexus_benchmark_grant_v1 enable row level security;
alter table public.nexus_benchmark_hold_v1 enable row level security;
revoke all on public.nexus_benchmark_grant_v1,public.nexus_benchmark_hold_v1 from public,anon,authenticated;
grant select,insert,update on public.nexus_benchmark_grant_v1,public.nexus_benchmark_hold_v1 to service_role;
-- Caller must be the server after its separate authenticated owner check.
create function public.nexus_benchmark_open_v1(p_owner uuid) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_owner is null then return false; end if;
 insert into public.nexus_benchmark_grant_v1(owner_id,expires_at) values(p_owner,now()+interval '15 minutes') on conflict(owner_id) do nothing;
 return found;
end $$;
create function public.nexus_benchmark_revoke_v1(p_owner uuid) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 update public.nexus_benchmark_grant_v1 set revoked_at=now() where owner_id=p_owner and revoked_at is null;
 return found;
end $$;
create function public.nexus_benchmark_reserve_v1(p_owner uuid,p_request uuid,p_case text,p_amount bigint) returns boolean language plpgsql security invoker set search_path='' as $$
declare g public.nexus_benchmark_grant_v1%rowtype; used bigint; n bigint; pending bigint;
begin
 if p_owner is null or p_request is null or p_case is null or p_case !~ '^(chat|math|logic|code|context|instruction)-[1-4]$' or p_amount is null or p_amount<1 or p_amount>300000 then return false; end if;
 select * into g from public.nexus_benchmark_grant_v1 where owner_id=p_owner for update;
 if not found or g.blocked or g.revoked_at is not null or g.expires_at<=clock_timestamp() then return false; end if;
 select coalesce(sum(coalesce(actual_microusd,reserved_microusd)),0),count(*),count(*) filter(where actual_microusd is null)
 into used,n,pending from public.nexus_benchmark_hold_v1 where owner_id=p_owner;
 -- A lost provider response or unresolved charge blocks every further request. No automatic release.
 if pending>0 or n>=24 or used+p_amount>300000 then return false; end if;
 insert into public.nexus_benchmark_hold_v1(request_id,owner_id,case_id,reserved_microusd) values(p_request,p_owner,p_case,p_amount) on conflict do nothing;
 return found;
end $$;
create function public.nexus_benchmark_settle_v1(p_owner uuid,p_request uuid,p_actual bigint) returns boolean language plpgsql security invoker set search_path='' as $$
declare h public.nexus_benchmark_hold_v1%rowtype;
begin
 if p_actual is null or p_actual<0 or p_actual>1000000000000 then return false; end if;
 perform 1 from public.nexus_benchmark_grant_v1 where owner_id=p_owner for update;
 if not found then return false; end if;
 select * into h from public.nexus_benchmark_hold_v1 where owner_id=p_owner and request_id=p_request for update;
 if not found then return false; end if;
 if h.actual_microusd is not null then return h.actual_microusd=p_actual; end if;
 update public.nexus_benchmark_hold_v1 set actual_microusd=p_actual where owner_id=p_owner and request_id=p_request;
 -- Never hide an overcharge; stop the campaign instead. An external provider-side cap is still required.
 if p_actual>h.reserved_microusd then update public.nexus_benchmark_grant_v1 set blocked=true where owner_id=p_owner; end if;
 return true;
end $$;
revoke all on function public.nexus_benchmark_open_v1(uuid),public.nexus_benchmark_revoke_v1(uuid),public.nexus_benchmark_reserve_v1(uuid,uuid,text,bigint),public.nexus_benchmark_settle_v1(uuid,uuid,bigint) from public,anon,authenticated;
grant execute on function public.nexus_benchmark_open_v1(uuid),public.nexus_benchmark_revoke_v1(uuid),public.nexus_benchmark_reserve_v1(uuid,uuid,text,bigint),public.nexus_benchmark_settle_v1(uuid,uuid,bigint) to service_role;
commit;
