-- Isolated CI database only.
do $$
begin
 if has_function_privilege('anon','public.nexus_image_storage_claim_delete(uuid,uuid)','EXECUTE')
 or has_function_privilege('authenticated','public.nexus_image_storage_finish_delete(uuid,uuid)','EXECUTE') then
  raise exception 'delete privilege leak';
 end if;
end $$;
begin;
insert into public.nexus_chats(id,user_id,messages,archived) values
 ('delete-fork','00000000-0000-4000-8000-000000000001','[{"role":"assistant","imageAssetId":"30000000-0000-4000-8000-000000000001"}]',true);
set local role service_role;
do $$
declare
 u uuid:='00000000-0000-4000-8000-000000000001';
 v uuid:='00000000-0000-4000-8000-000000000002';
 a uuid:='30000000-0000-4000-8000-000000000001';
 b uuid:='30000000-0000-4000-8000-000000000002';
 c uuid:='30000000-0000-4000-8000-000000000003';
begin
 if not public.nexus_image_storage_reserve(u,a,1024) or not public.nexus_image_storage_commit(u,a,1024) then raise exception 'fixture a'; end if;
 if not public.nexus_image_storage_reserve(u,b,1024) or not public.nexus_image_storage_commit(u,b,1024) then raise exception 'fixture b'; end if;
 if not public.nexus_image_storage_reserve(u,c,1024) then raise exception 'fixture c'; end if;
 if public.nexus_image_storage_claim_delete(u,a) then raise exception 'referenced asset claim'; end if;
 if public.nexus_image_storage_claim_delete(v,b) then raise exception 'other owner claim'; end if;
 if public.nexus_image_storage_claim_delete(u,c) then raise exception 'reserved asset claim'; end if;
 if public.nexus_image_storage_finish_delete(u,b) then raise exception 'finish without claim'; end if;
 if not public.nexus_image_storage_claim_delete(u,b) then raise exception 'claim denied'; end if;
 if not public.nexus_image_storage_claim_delete(u,b) then raise exception 'resume denied'; end if;
 if public.nexus_image_storage_finish_delete(v,b) then raise exception 'other owner finish'; end if;
 if not exists(select 1 from public.nexus_image_storage_assets where id=b and state='deleting' and bytes=1024) then raise exception 'hold missing'; end if;
 if not public.nexus_image_storage_finish_delete(u,b) then raise exception 'finish failed'; end if;
 if exists(select 1 from public.nexus_image_storage_assets where id=b) then raise exception 'hold not released'; end if;
end $$;
rollback;
