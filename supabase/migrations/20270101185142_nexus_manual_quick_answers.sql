set local lock_timeout = '3s';

-- Existing catalog rows stay untouched. Only the owner API sets these keys.
alter table public.nexus_cache_entries add column manual_keys text[];
alter table public.nexus_cache_entries add constraint nexus_cache_manual_shape check (
  case when model='manual-1' then
    category='manual' and source='' and manual_keys is not null and
    cardinality(manual_keys)=cardinality(aliases)+1 and cardinality(manual_keys) between 1 and 11
    and length(btrim(question)) between 1 and 180 and length(btrim(answer)) between 1 and 1500
  else manual_keys is null end
);
update public.nexus_cache_policies set ttl=ttl || '{"manual":365}'::jsonb, epoch=gen_random_uuid() where id;

-- Serialize these rare administrative writes. A title and any of its other
-- spellings reserve the same namespace, even when a draft is being reviewed.
create function public.nexus_cache_guard_manual() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.model='manual-1' and new.status <> 'DELETED' then
    perform 1 from public.nexus_cache_policies where id for update;
    if exists (select 1 from public.nexus_cache_entries e
      where e.model='manual-1' and e.id<>new.id and e.status <> 'DELETED'
        and e.manual_keys && new.manual_keys) then
      raise unique_violation using message='duplicate manual question';
    end if;
  end if;
  return new;
end
$$;
revoke all on function public.nexus_cache_guard_manual() from public,anon,authenticated;
create trigger cache_manual_guard before insert or update of manual_keys,status
on public.nexus_cache_entries for each row execute function public.nexus_cache_guard_manual();

-- The server fetches only published phrases for local matching. Re-read the
-- matching id and version through the same view before returning its answer.
create view public.nexus_cache_manual_active with (security_invoker=true) as
select e.id,e.version,e.manual_keys,e.model,e.intent,e.lang,e.category,e.question,
  e.answer,e.source,e.aliases,e.pinned,e.status,e.verified_at,e.expires_at,e.quality
from public.nexus_cache_entries e cross join public.nexus_cache_policies p
where p.enabled and e.model='manual-1' and e.status='VERIFIED' and e.quality>=95
  and e.verified_at<=now() and e.expires_at>now()
  and e.verified_at+make_interval(days=>least(365,greatest(1,(p.ttl->>'manual')::int)))>now();
revoke all on public.nexus_cache_manual_active from public,anon,authenticated;
grant select on public.nexus_cache_manual_active to service_role;

-- Include both collections in the owner dashboard total.
create or replace function public.nexus_admin_operations()
returns jsonb language sql stable security invoker set search_path='' set statement_timeout='2s' as $$
 with audit as (
   select action, count(*) filter (where success) as ok,
          count(*) filter (where not success) as failed
   from public.nexus_byok_audit
   where created_at >= now() - interval '24 hours' and created_at < now()
     and action in ('connect','POST connections rotate','DELETE connections','PUT admin')
   group by action
 ), knowledge as (
   select count(*) filter(where status='PENDING_REVIEW') as pending,
          count(*) filter(where status='QUARANTINED') as quarantined,
          count(*) filter(where status='VERIFIED' and model in ('concept-1','manual-1') and verified_at<=now() and expires_at>now()
            and verified_at+make_interval(days=>least(365,greatest(1,(p.ttl->>category)::int)))>now()) as ready
   from public.nexus_cache_entries cross join public.nexus_cache_policies p
 )
 select jsonb_build_object(
   'events',coalesce((select jsonb_object_agg(action,jsonb_build_object('ok',ok,'failed',failed)) from audit),'{}'::jsonb),
   'knowledge',(select to_jsonb(k) from knowledge k),
   'cache',p.enabled,
   'enabled',b.enabled,'accepting',b.accepting,'disabled',b.disabled,
   'overdue',(select count(*) from public.nexus_byok_usage
     where created_at>=now()-interval '24 hours' and created_at<now()-interval '5 minutes' and status='pending')
 ) from public.nexus_byok_flags b cross join public.nexus_cache_policies p where b.id and p.id
$$;
revoke all on function public.nexus_admin_operations() from public,anon,authenticated;
grant execute on function public.nexus_admin_operations() to service_role;

notify pgrst,'reload schema';
