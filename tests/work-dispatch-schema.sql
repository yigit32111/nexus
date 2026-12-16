-- Disposable PostgreSQL fixture only. No real user accounts or data.
do $$
declare t regclass := 'public.nexus_work_jobs'::regclass;
begin
 if not exists(select 1 from pg_class where oid=t and relrowsecurity) then raise exception 'RLS missing'; end if;
 if has_table_privilege('anon',t,'SELECT,INSERT,UPDATE,DELETE') or has_table_privilege('authenticated',t,'SELECT,INSERT,UPDATE,DELETE') then raise exception 'client access'; end if;
 if not has_table_privilege('service_role',t,'SELECT') or not has_table_privilege('service_role',t,'INSERT') or not has_table_privilege('service_role',t,'UPDATE') then raise exception 'missing worker access'; end if;
end $$;
set role service_role;
insert into public.nexus_work_jobs(user_id,id,task,status,mode,expires_at,dispatch_phase,dispatch_cursor) values
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011','{}','running','remaining',clock_timestamp()+interval '4 minutes','ready',0),
 ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000012','{}','running','remaining',clock_timestamp()+interval '4 minutes','ready',0);
-- Old record remains explicitly uncertain.
insert into public.nexus_work_jobs(user_id,id,task,status,mode,expires_at) values
 ('00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000013','{}','running','remaining',clock_timestamp()-interval '1 second');
do $$
begin
 if not exists(select 1 from public.nexus_work_jobs where user_id='00000000-0000-4000-8000-000000000003' and dispatch_phase='legacy' and dispatch_cursor is null) then raise exception 'legacy state not retained'; end if;
end $$;
