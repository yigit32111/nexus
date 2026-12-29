\set ON_ERROR_STOP on
begin;
do $$begin
 if has_function_privilege('anon','public.nexus_admin_operations()','execute') or
    has_function_privilege('authenticated','public.nexus_admin_operations()','execute') then
    raise exception 'browser can read operations';
 end if;
end$$;
set local role service_role;
do $$
declare u uuid:='00000000-0000-4000-8000-000000000001'; result jsonb;
begin
 insert into public.nexus_byok_audit(user_id,action,success,created_at)
 select u,a,s,now()-age from (values
 ('connect',true,interval '3 hours'),('connect',false,interval '1 hour'),
 ('connect',true,interval '25 hours'),('PUT admin',true,interval '1 minute'),
 ('private-marker',false,interval '12 minutes')) as rows(a,s,age);
 insert into public.nexus_byok_usage(user_id,request_id,provider,model,created_at)
 select u,gen_random_uuid(),'openai','private-marker',now()-age
 from (values(interval '6 minutes'),(interval '1 minute'),(interval '25 hours')) as rows(age);
 result:=public.nexus_admin_operations();
 if result is null or result->'events' is distinct from '{"connect":{"ok":1,"failed":1},"PUT admin":{"ok":1,"failed":0}}'::jsonb
 or result->>'overdue' is distinct from '1' or result::text like '%private-marker%' or result::text like '%'||u||'%'
 then raise exception 'scope, isolation or aggregation'; end if;
end$$;
rollback;
