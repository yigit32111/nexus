-- Inventory is read-only and owner-scoped; incomplete snapshots report unknown counts.
do $$
begin
 if not has_column_privilege('service_role','public.nexus_chats','user_id','SELECT')
 or not has_column_privilege('service_role','public.nexus_chats','messages','SELECT')
 or has_table_privilege('service_role','public.nexus_chats','SELECT')
 or has_column_privilege('service_role','public.nexus_chats','id','SELECT') then
  raise exception 'inventory grants must match production column scope';
 end if;
 if has_function_privilege('anon','public.nexus_image_storage_inventory(uuid)','EXECUTE')
 or has_function_privilege('authenticated','public.nexus_image_storage_inventory(uuid)','EXECUTE') then
  raise exception 'inventory privilege leak';
 end if;
end $$;
begin;
insert into public.nexus_chats(id,user_id,messages,archived) values
 ('chat-a','00000000-0000-4000-8000-000000000001','[{"role":"assistant","imageAssetId":"20000000-0000-4000-8000-000000000001"}]',false),
 ('fork-a','00000000-0000-4000-8000-000000000001','[{"role":"assistant","imageAssetId":"20000000-0000-4000-8000-000000000001"}]',true),
 ('other-account','00000000-0000-4000-8000-000000000002','[{"role":"assistant","imageAssetId":"20000000-0000-4000-8000-000000000001"}]',false);
set local role service_role;
do $$
declare
 u uuid:='00000000-0000-4000-8000-000000000001';
 v uuid:='00000000-0000-4000-8000-000000000002';
 a uuid:='20000000-0000-4000-8000-000000000001';
 b uuid:='20000000-0000-4000-8000-000000000002';
begin
 if not public.nexus_image_storage_reserve(u,a,1024) or not public.nexus_image_storage_commit(u,a,1024) then raise exception 'fixture commit'; end if;
 if not public.nexus_image_storage_reserve(u,b,1024) then raise exception 'fixture reserve'; end if;
 if not exists(select 1 from public.nexus_image_storage_inventory(u) where asset_id=a and reference_count=2 and inventory_complete and asset_state='stored') then raise exception 'reference count mismatch'; end if;
 if not exists(select 1 from public.nexus_image_storage_inventory(u) where asset_id=b and reference_count=0 and asset_state='reserved') then raise exception 'reservation missing'; end if;
 if exists(select 1 from public.nexus_image_storage_inventory(v) where asset_id in (a,b)) then raise exception 'cross-owner inventory'; end if;
end $$;
reset role;
insert into public.nexus_chats(id,user_id,messages) values ('malformed','00000000-0000-4000-8000-000000000001','{}');
set local role service_role;
do $$
begin
 if exists(select 1 from public.nexus_image_storage_inventory('00000000-0000-4000-8000-000000000001') where inventory_complete or reference_count is not null) then raise exception 'incomplete snapshot reported reliable counts'; end if;
end $$;
rollback;
