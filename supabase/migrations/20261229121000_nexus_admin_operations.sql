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

-- Compare against the complete policy seen by the owner. The row lock acquired
-- by UPDATE serializes competing saves and the audit insert shares its commit.
create function public.nexus_admin_set_byok(
  p_actor uuid, p_expected jsonb, p_enabled boolean, p_accepting boolean, p_disabled text[]
) returns boolean language plpgsql security invoker set search_path='' set lock_timeout='2s' as $$
declare changed boolean;
begin
  update public.nexus_byok_flags f
  set enabled=p_enabled, accepting=p_accepting, disabled=p_disabled
  where f.id and jsonb_build_object('enabled',f.enabled,'accepting',f.accepting,'disabled',f.disabled)=p_expected;
  changed := found;
  insert into public.nexus_byok_audit(user_id,action,success) values(p_actor,'PUT admin',changed);
  return changed;
end$$;
revoke all on function public.nexus_admin_set_byok(uuid,jsonb,boolean,boolean,text[]) from public,anon,authenticated;
grant execute on function public.nexus_admin_set_byok(uuid,jsonb,boolean,boolean,text[]) to service_role;
commit;
