-- Explicit owner-requested removal only. Never use this RPC for automatic garbage collection.
-- The caller must warn that offline copies may still reference an explicitly removed asset.
-- Apply only after CI and lifecycle review.
begin;
create function public.nexus_image_storage_claim_delete(p_user uuid,p_asset uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_user is null or p_asset is null then return false; end if;
 perform 1 from public.nexus_image_storage_accounts where user_id=p_user for update;
 if not found then return false; end if;
 -- A deleting record is a resumable tombstone; the object is no longer served.
 -- The quota remains occupied until removal is independently confirmed.
 if not exists(
  select 1 from public.nexus_image_storage_inventory(p_user) i
  where i.asset_id=p_asset and i.inventory_complete and i.reference_count=0
    and i.asset_state in ('stored','orphaned','deleting')
 ) then return false; end if;
 update public.nexus_image_storage_assets set state='deleting'
 where id=p_asset and user_id=p_user and state in ('stored','orphaned','deleting');
 return found;
end $$;
-- Called only after the Storage API confirms object absence, not after an ambiguous timeout.
create function public.nexus_image_storage_finish_delete(p_user uuid,p_asset uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_user is null or p_asset is null then return false; end if;
 perform 1 from public.nexus_image_storage_accounts where user_id=p_user for update;
 if not found then return false; end if;
 delete from public.nexus_image_storage_assets
 where id=p_asset and user_id=p_user and state='deleting';
 return found;
end $$;
revoke all on function public.nexus_image_storage_claim_delete(uuid,uuid),
 public.nexus_image_storage_finish_delete(uuid,uuid) from public,anon,authenticated;
grant execute on function public.nexus_image_storage_claim_delete(uuid,uuid),
 public.nexus_image_storage_finish_delete(uuid,uuid) to service_role;
commit;
