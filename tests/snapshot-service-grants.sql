-- Isolated PostgreSQL only. The fixtures contain fictional accounts and documents.
begin;
do $$
declare
 snapshot regclass;
begin
 foreach snapshot in array array['public.nexus_memory_snapshots', 'public.nexus_canvas_snapshots']::regclass[] loop
  if not (select relrowsecurity from pg_class where oid = snapshot)
  or has_table_privilege('anon', snapshot, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
  or has_table_privilege('authenticated', snapshot, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN') then
   raise exception 'snapshot is exposed to a browser role: %', snapshot;
  end if;
  if not has_table_privilege('service_role', snapshot, 'SELECT')
  or not has_table_privilege('service_role', snapshot, 'INSERT')
  or not has_table_privilege('service_role', snapshot, 'UPDATE')
  or has_table_privilege('service_role', snapshot, 'DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN') then
   raise exception 'unexpected snapshot service grants: %', snapshot;
  end if;
 end loop;
 if has_function_privilege('anon', 'public.nexus_canvas_snapshot_write(uuid,bigint,jsonb)', 'EXECUTE')
 or has_function_privilege('authenticated', 'public.nexus_canvas_snapshot_write(uuid,bigint,jsonb)', 'EXECUTE') then
  raise exception 'Canvas write exposed to a browser role';
 end if;
end $$;

insert into auth.users(id) values ('81000000-0000-4000-8000-000000000001'), ('81000000-0000-4000-8000-000000000002');
set local role service_role;
do $$
declare
 a uuid := '81000000-0000-4000-8000-000000000001';
 b uuid := '81000000-0000-4000-8000-000000000002';
 draft jsonb := '{"title":"sample.txt","language":"text","content":"sample","activeVersionIndex":0,"versions":[{"id":"first","label":"v1","content":"sample","createdAt":1}]}';
 other_draft jsonb := jsonb_set(draft, '{title}', '"second.txt"');
begin
 if public.nexus_canvas_snapshot_write(a, 0, draft) is distinct from 1::bigint
 or public.nexus_canvas_snapshot_write(b, 0, other_draft) is distinct from 1::bigint then
  raise exception 'service could not create both Canvas snapshots';
 end if;
 if not exists (select 1 from public.nexus_canvas_snapshots where user_id = a and revision = 1 and doc = draft) then
  raise exception 'first Canvas snapshot was not readable';
 end if;
 if public.nexus_canvas_snapshot_write(a, 1, null) is distinct from 2::bigint then
  raise exception 'service could not save a Canvas deletion tombstone';
 end if;
 if public.nexus_canvas_snapshot_write(a, 1, draft) is not null
 or not exists (select 1 from public.nexus_canvas_snapshots where user_id = a and revision = 2 and doc is null) then
  raise exception 'stale Canvas write restored a deleted document';
 end if;
 if not exists (select 1 from public.nexus_canvas_snapshots where user_id = b and revision = 1 and doc = other_draft) then
  raise exception 'first account deletion affected the second Canvas snapshot';
 end if;
end $$;
reset role;

delete from auth.users where id = '81000000-0000-4000-8000-000000000001';
do $$ begin
 if exists (select 1 from public.nexus_canvas_snapshots where user_id = '81000000-0000-4000-8000-000000000001')
 or not exists (select 1 from public.nexus_canvas_snapshots where user_id = '81000000-0000-4000-8000-000000000002') then
  raise exception 'Canvas account deletion did not cascade only to its own snapshot';
 end if;
end $$;
rollback;
