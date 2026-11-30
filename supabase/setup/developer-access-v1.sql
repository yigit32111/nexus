-- Only a fixed diagnostic benchmark is authorized, never arbitrary SQL, shell or user documents.
create table if not exists public.nexus_developer_access_v1 (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 enabled_until timestamptz not null default '-infinity',
 last_run_at timestamptz,
 lease_id uuid,
 lease_until timestamptz,
 last_status text check(last_status in ('running','passed','failed','revoked')),
 last_completed_at timestamptz
);
alter table public.nexus_developer_access_v1 enable row level security;
revoke all on public.nexus_developer_access_v1 from public,anon,authenticated;
grant select,insert,update,delete on public.nexus_developer_access_v1 to service_role;
create or replace function public.nexus_claim_developer_benchmark_v1(p_owner uuid,p_lease uuid)
returns boolean language plpgsql security invoker set search_path=public
as $$
declare n integer;
begin
 update public.nexus_developer_access_v1
 set lease_id=p_lease,lease_until=now()+interval '45 seconds',last_run_at=now(),last_status='running'
 where owner_id=p_owner and enabled_until>now()
 and (last_run_at is null or last_run_at<=now()-interval '60 seconds')
 and (lease_until is null or lease_until<=now());
 get diagnostics n=row_count;
 return n=1;
end;
$$;
revoke all on function public.nexus_claim_developer_benchmark_v1(uuid,uuid) from public,anon,authenticated;
grant execute on function public.nexus_claim_developer_benchmark_v1(uuid,uuid) to service_role;
