begin;
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000081'),('00000000-0000-4000-8000-000000000082');
set local role service_role;
do $$
declare u uuid:='00000000-0000-4000-8000-000000000081'; v uuid:='00000000-0000-4000-8000-000000000082'; r uuid:=gen_random_uuid(); t uuid;
begin
 if has_table_privilege('authenticated','public.nexus_support_tickets','select') or has_function_privilege('anon','public.nexus_support_create(uuid,uuid,text,text,text)','execute') or has_function_privilege('authenticated','public.nexus_support_update(uuid,text,text)','execute') then raise exception 'client privilege'; end if;
 t:=public.nexus_support_create(u,r,'bug','Test ticket','Synthetic issue only');
 if t is null or public.nexus_support_create(u,r,'bug','Test ticket','Synthetic issue only') is distinct from t then raise exception 'idempotence'; end if;
 if public.nexus_support_create(v,r,'bug','Test ticket','Synthetic issue only') is not distinct from t then raise exception 'cross account collision'; end if;
 if public.nexus_support_create(u,gen_random_uuid(),'invalid','Test ticket','Synthetic issue only') is not null then raise exception 'invalid category'; end if;
 if public.nexus_support_create(u,gen_random_uuid(),'bug','Test ticket','Synthetic issue only') is null or public.nexus_support_create(u,gen_random_uuid(),'bug','Test ticket','Synthetic issue only') is null then raise exception 'quota too strict'; end if;
 if public.nexus_support_create(u,gen_random_uuid(),'bug','Test ticket','Synthetic issue only') is not null then raise exception 'quota bypass'; end if;
 if not public.nexus_support_update(t,'in_progress',null) or public.nexus_support_update(t,'in_progress',null) then raise exception 'invalid review transition'; end if;
 if public.nexus_support_update(t,'resolved',null) or not public.nexus_support_update(t,'resolved','Synthetic resolution') then raise exception 'resolution transition'; end if;
 if public.nexus_support_update(t,'resolved','Overwrite') then raise exception 'resolved overwrite'; end if;
 if not exists(select 1 from public.nexus_support_tickets where id=t and user_id=u and status='resolved' and response='Synthetic resolution') then raise exception 'wrong ticket'; end if;
end $$;
rollback;
