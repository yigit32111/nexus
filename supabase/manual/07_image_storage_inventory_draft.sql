-- Read-only reconciliation inventory; no automatic deletion or hold release.
-- Apply only after the reservations draft and explicit production review.
begin;
create function public.nexus_image_storage_inventory(p_user uuid)
returns table(asset_id uuid, asset_state text, asset_bytes bigint, created_at timestamptz, reference_count bigint, inventory_complete boolean)
language sql stable security invoker set search_path='' as $$
 with chats as materialized (
  select c.messages from public.nexus_chats c where c.user_id=p_user limit 5001
 ), quality as (
  select count(*)<=5000 and coalesce(bool_and(jsonb_typeof(messages)='array'),true) and count(*)=count(messages) as complete
  from chats
 ), refs as (
  select lower(m.value->>'imageAssetId') as asset, count(*) as n
  from chats c cross join lateral jsonb_array_elements(
   case when jsonb_typeof(c.messages)='array' then c.messages else '[]'::jsonb end
  ) m(value)
  where jsonb_typeof(m.value->'imageAssetId')='string'
  group by lower(m.value->>'imageAssetId')
 )
 select a.id,a.state,a.bytes,a.created_at,
  case when q.complete then coalesce(r.n,0) else null end,
  q.complete
 from public.nexus_image_storage_assets a cross join quality q
 left join refs r on r.asset=a.id::text
 where a.user_id=p_user
 order by a.created_at,a.id
 limit 50
$$;
revoke all on function public.nexus_image_storage_inventory(uuid) from public,anon,authenticated;
grant execute on function public.nexus_image_storage_inventory(uuid) to service_role;
commit;
