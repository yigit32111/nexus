begin;
-- Only aggregate, allowlisted operations. Do not return identifiers, raw action
-- strings, prompts, provider payloads, credential metadata or billing records.
create index nexus_byok_audit_operations on public.nexus_byok_audit(created_at)
 where action in ('connect','POST connections rotate','DELETE connections','PUT admin');

create function public.nexus_admin_operations()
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
          count(*) filter(where status='VERIFIED' and model='concept-1' and expires_at>now()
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
commit;
