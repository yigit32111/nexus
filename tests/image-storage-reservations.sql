-- Run against disposable PostgreSQL only, after 07_image_storage_reservations_draft.sql.
do $$
begin
 if has_table_privilege('authenticated','public.nexus_image_storage_assets','SELECT') or
    has_table_privilege('anon','public.nexus_image_storage_assets','INSERT') or
    has_function_privilege('authenticated','public.nexus_image_storage_reserve(uuid,uuid,bigint)','EXECUTE') or
    has_function_privilege('anon','public.nexus_image_storage_commit(uuid,uuid,bigint)','EXECUTE') or
    has_function_privilege('authenticated','public.nexus_image_storage_release_unused(uuid,uuid)','EXECUTE') then
   raise exception 'image storage privilege leak';
 end if;
end $$;
begin;
set local role service_role;
do $$
declare
 u uuid:='00000000-0000-4000-8000-000000000001';
 v uuid:='00000000-0000-4000-8000-000000000002';
 a uuid:='10000000-0000-4000-8000-000000000001';
 i int;
begin
 if public.nexus_image_storage_reserve(u,a,7340033) then raise exception 'oversized reservation'; end if;
 if not public.nexus_image_storage_reserve(u,a,7340032) then raise exception 'reservation failed'; end if;
 if public.nexus_image_storage_reserve(u,a,1) then raise exception 'duplicate asset'; end if;
 if public.nexus_image_storage_commit(v,a,1) or public.nexus_image_storage_release_unused(v,a) then raise exception 'cross-owner mutation'; end if;
 if public.nexus_image_storage_commit(u,a,7340033) then raise exception 'oversized commit'; end if;
 if not public.nexus_image_storage_commit(u,a,1024) then raise exception 'commit failed'; end if;
 if public.nexus_image_storage_release_unused(u,a) then raise exception 'stored asset release'; end if;
 if public.nexus_image_storage_commit(u,a,1) then raise exception 'second commit accepted'; end if;
 for i in 1..14 loop
  if not public.nexus_image_storage_reserve(u,gen_random_uuid(),7340032) then raise exception 'unexpected byte quota denial'; end if;
 end loop;
 if public.nexus_image_storage_reserve(u,gen_random_uuid(),7340032) then raise exception 'byte quota exceeded'; end if;
 for i in 1..50 loop
  if not public.nexus_image_storage_reserve(v,gen_random_uuid(),1) then raise exception 'unexpected object quota denial'; end if;
 end loop;
 if public.nexus_image_storage_reserve(v,gen_random_uuid(),1) then raise exception 'object quota exceeded'; end if;
end $$;
rollback;
