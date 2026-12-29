begin;
do $$begin
 if has_table_privilege('authenticated','public.nexus_cache_maintenance','select')
 or has_table_privilege('anon','public.nexus_provider_credentials','select')
 or has_function_privilege('authenticated','public.nexus_cache_maintenance_tick()','execute')
 or not exists(select from pg_constraint where conrelid='public.nexus_byok_audit'::regclass and contype='p')
 then raise exception 'roles or audit primary key'; end if;
end$$;
insert into auth.users(id) values('00000000-0000-4000-8000-000000000001');
set local role service_role;
do $$
declare
 u uuid:='00000000-0000-4000-8000-000000000001';
 c uuid:=gen_random_uuid();
 preference text:='byok/groq/'||c::text||'/openai/test';
 stale uuid:=gen_random_uuid();
 recent uuid:=gen_random_uuid();
begin
 insert into public.nexus_provider_connections(id,user_id,provider,label,last_four,models)
 values(c,u,'groq','fixture','test','[{"id":"openai/test"}]');
 insert into public.nexus_provider_preferences values(u,preference);
 update public.nexus_provider_connections set models=models where id=c;
 if (select model from public.nexus_provider_preferences where user_id=u)<>preference then raise exception 'lost default';end if;
 update public.nexus_provider_connections set enabled=false where id=c;
 if (select model from public.nexus_provider_preferences where user_id=u)<>'auto' then raise exception 'disabled default';end if;
 update public.nexus_provider_preferences set model=preference where user_id=u;
 delete from public.nexus_provider_connections where id=c;
 if (select model from public.nexus_provider_preferences where user_id=u)<>'auto' then raise exception 'orphaned default';end if;

 insert into public.nexus_cache_metrics(id,layer,shadow,ms,created_at)
 values(stale,'miss',false,0,now()-interval '31 days'),(recent,'miss',false,0,now());
 if exists(select from public.nexus_cache_metrics where id=stale)
 or not exists(select from public.nexus_cache_metrics where id=recent) then raise exception 'retention';end if;
 insert into public.nexus_cache_metrics(id,layer,shadow,ms,created_at) values(stale,'miss',false,0,now()-interval '31 days');
 if not exists(select from public.nexus_cache_metrics where id=stale) then raise exception 'duplicate maintenance';end if;
end$$;
rollback;
