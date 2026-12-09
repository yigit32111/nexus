-- Isolated database only. All fixture records are fictional.
begin;
insert into auth.users(id) values ('80000000-0000-4000-8000-000000000001'),('80000000-0000-4000-8000-000000000002');
set local role service_role;
do $$
declare
 a uuid:='80000000-0000-4000-8000-000000000001';
 b uuid:='80000000-0000-4000-8000-000000000002';
 first_record jsonb:='[{"id":"fixture-1","text":"Example project","category":"Proje","approved":true,"createdAt":123}]';
 other_record jsonb:='[{"id":"fixture-2","text":"Second project","category":"Proje","approved":false,"createdAt":456}]';
begin
 if has_table_privilege('anon','public.nexus_memory_snapshots','SELECT,INSERT,UPDATE,DELETE')
 or has_table_privilege('authenticated','public.nexus_memory_snapshots','SELECT,INSERT,UPDATE,DELETE')
 or has_function_privilege('anon','public.nexus_memory_snapshot_write(uuid,bigint,jsonb)','EXECUTE')
 or has_function_privilege('authenticated','public.nexus_memory_snapshot_write(uuid,bigint,jsonb)','EXECUTE')
 then raise exception 'memory exposed to browser roles'; end if;
 if public.nexus_memory_snapshot_write(a,0,first_record) is distinct from 1::bigint then raise exception 'initial creation failed'; end if;
 if public.nexus_memory_snapshot_write(a,0,other_record) is not null then raise exception 'initial overwrite accepted'; end if;
 if public.nexus_memory_snapshot_write(b,0,other_record) is distinct from 1::bigint then raise exception 'second account failed'; end if;
 if public.nexus_memory_snapshot_write(a,1,'[]'::jsonb) is distinct from 2::bigint then raise exception 'explicit clear failed'; end if;
 if public.nexus_memory_snapshot_write(a,1,first_record) is not null then raise exception 'stale device resurrected deleted memory'; end if;
 if public.nexus_memory_snapshot_write(a,2,first_record||first_record) is not null then raise exception 'duplicate record id accepted'; end if;
 if public.nexus_memory_snapshot_write(a,2,'[{"id":"a"}]') is not null then raise exception 'invalid record accepted'; end if;
 if public.nexus_memory_snapshot_write(a,2,'{"records":[]}') is not null then raise exception 'invalid snapshot accepted'; end if;
 if public.nexus_memory_snapshot_write(a,2,'[{"id":"a","text":"X","category":"Diğer","approved":true,"createdAt":123,"secret":"unexpected"}]') is not null then raise exception 'unexpected field accepted'; end if;
 if not exists(select 1 from public.nexus_memory_snapshots where user_id=a and revision=2 and records='[]'::jsonb) then raise exception 'clear not preserved'; end if;
 if not exists(select 1 from public.nexus_memory_snapshots where user_id=b and revision=1 and records=other_record) then raise exception 'cross-account mutation'; end if;
end $$;
reset role;
delete from auth.users where id='80000000-0000-4000-8000-000000000001';
do $$ begin
 if exists(select 1 from public.nexus_memory_snapshots where user_id='80000000-0000-4000-8000-000000000001') then raise exception 'account memory not cascaded'; end if;
end $$;
rollback;
