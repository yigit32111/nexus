begin;
set local lock_timeout='3s';

alter table public.nexus_byok_audit add column id uuid default gen_random_uuid() primary key;
create index nexus_gift_pro_granted_by on public.nexus_gift_pro(granted_by);
create index nexus_gift_pro_revoked_by on public.nexus_gift_pro(revoked_by);
create index nexus_cache_feedback_time on public.nexus_cache_feedback(created_at);

-- Retire a removed/disabled default atomically, including after a catalog refresh.
create function public.nexus_retire_default() returns trigger
language plpgsql security invoker set search_path='' as $$
declare
 prefix text := 'byok/'||old.provider||'/'||old.id::text||'/';
 active_models jsonb := '[]';
begin
 if tg_op='UPDATE' and new.enabled and new.status='CONNECTED' then
  active_models:=new.models;
 end if;
 update public.nexus_provider_preferences
 set model='auto'
 where user_id=old.user_id and starts_with(model,prefix)
 and not active_models @> jsonb_build_array(jsonb_build_object('id',substr(model,length(prefix)+1)));
 return null;
end$$;
revoke all on function public.nexus_retire_default() from public,anon,authenticated;
create trigger nexus_retire_default after delete or update of models,enabled,status
 on public.nexus_provider_connections for each row execute function public.nexus_retire_default();

-- One small batch per ten minutes of active telemetry. No idle cron, no queues.
create table public.nexus_cache_maintenance(
 singleton boolean primary key default true check(singleton),
 next_batch timestamptz not null default '-infinity'
);
alter table public.nexus_cache_maintenance enable row level security;
revoke all on public.nexus_cache_maintenance from public,anon,authenticated,service_role;
grant select, update on public.nexus_cache_maintenance to service_role;
insert into public.nexus_cache_maintenance default values;

create function public.nexus_cache_maintenance_tick() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if exists(select from public.nexus_cache_maintenance
           where next_batch<=now() for update skip locked) then
  update public.nexus_cache_maintenance set next_batch=now()+interval '10 minutes';
  perform public.nexus_cache_cleanup();
 end if;
 return null;
end$$;
revoke all on function public.nexus_cache_maintenance_tick() from public,anon,authenticated;
create trigger nexus_cache_maintenance_tick after insert on public.nexus_cache_metrics
 for each statement execute function public.nexus_cache_maintenance_tick();
commit;
