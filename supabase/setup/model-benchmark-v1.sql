-- Owner-approved, short-lived benchmark authorization; no grants are activated by migration.
begin;
create table public.nexus_model_benchmark_grants(
 owner_id uuid primary key references auth.users(id),
 grant_id uuid not null unique,
 expires_at timestamptz not null,
 calls integer not null default 0 check(calls between 0 and 48),
 reserved_microusd bigint not null default 0 check(reserved_microusd between 0 and 300000),
 remote_allowed boolean not null default false
);
alter table public.nexus_model_benchmark_grants enable row level security;
revoke all on public.nexus_model_benchmark_grants from public,anon,authenticated;
grant select,insert,update on public.nexus_model_benchmark_grants to service_role;
create function public.nexus_begin_model_benchmark(p_owner uuid,p_grant uuid,p_remote boolean) returns boolean
language plpgsql set search_path='' as $$
begin
 if p_owner is null or p_grant is null or p_remote is null then return false; end if;
 insert into public.nexus_model_benchmark_grants(owner_id,grant_id,expires_at,remote_allowed)
 values(p_owner,p_grant,now()+interval '15 minutes',p_remote)
 on conflict(owner_id) do update set grant_id=excluded.grant_id,expires_at=excluded.expires_at,calls=0,reserved_microusd=0,remote_allowed=excluded.remote_allowed
 where public.nexus_model_benchmark_grants.expires_at<=now();
 return found;
end $$;
create function public.nexus_claim_model_benchmark(p_owner uuid,p_grant uuid,p_remote boolean,p_amount bigint) returns boolean
language plpgsql set search_path='' as $$
begin
 if p_owner is null or p_grant is null or p_remote is null or p_amount is null or p_amount not between 0 and 300000 then return false; end if;
 update public.nexus_model_benchmark_grants set calls=calls+1,reserved_microusd=reserved_microusd+p_amount
 where owner_id=p_owner and grant_id=p_grant and expires_at>now() and (not p_remote or remote_allowed)
 and calls<48 and reserved_microusd+p_amount<=300000;
 return found;
end $$;
revoke all on function public.nexus_begin_model_benchmark(uuid,uuid,boolean),public.nexus_claim_model_benchmark(uuid,uuid,boolean,bigint) from public,anon,authenticated;
grant execute on function public.nexus_begin_model_benchmark(uuid,uuid,boolean),public.nexus_claim_model_benchmark(uuid,uuid,boolean,bigint) to service_role;
commit;
