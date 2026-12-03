-- Read-only deployment checks. Passing is necessary, not sufficient for write activation.
with tables as (
 select name, to_regclass('public.'||name) as oid
 from unnest(array['nexus_image_storage_accounts','nexus_image_storage_assets']) as t(name)
), routines as (
 select signature,to_regprocedure('public.'||signature) as oid
 from unnest(array['nexus_image_storage_reserve(uuid,uuid,bigint)','nexus_image_storage_commit(uuid,uuid,bigint)','nexus_image_storage_release_unused(uuid,uuid)','nexus_image_storage_inventory(uuid)']) as f(signature)
)
select 'tables_present' as check_name,coalesce(bool_and(oid is not null),false) as passed from tables
union all
select 'row_security_enabled',coalesce(bool_and(coalesce(c.relrowsecurity,false)),false)
 from tables t left join pg_catalog.pg_class c on c.oid=t.oid
union all
select 'tables_service_only',coalesce(bool_and(case when oid is null then false else
 not has_table_privilege('anon',oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
 and not has_table_privilege('authenticated',oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
 and has_table_privilege('service_role',oid,'SELECT')
 end),false) from tables
union all
select 'routines_service_only',coalesce(bool_and(case when r.oid is null then false else
 not p.prosecdef and not has_function_privilege('anon',r.oid,'EXECUTE')
 and not has_function_privilege('authenticated',r.oid,'EXECUTE')
 and has_function_privilege('service_role',r.oid,'EXECUTE') end),false)
 from routines r left join pg_catalog.pg_proc p on p.oid=r.oid
union all
select 'inventory_chat_columns',has_column_privilege('service_role','public.nexus_chats','user_id','SELECT')
 and has_column_privilege('service_role','public.nexus_chats','messages','SELECT')
union all
select 'private_jpeg_bucket',exists(select 1 from storage.buckets where id='nexus-private-images'
 and public=false and file_size_limit=7340032 and allowed_mime_types=array['image/jpeg']::text[]);
