-- Experimental, service-only image storage reservations.
-- Apply only after isolated CI and an explicit production rollout review.

create table public.nexus_image_storage_accounts (
 user_id uuid primary key references auth.users(id) on delete restrict
);
create table public.nexus_image_storage_assets (
 id uuid primary key,
 user_id uuid not null references public.nexus_image_storage_accounts(user_id) on delete restrict,
 state text not null check(state in ('reserved','stored','orphaned','deleting')),
 bytes bigint not null check(bytes between 1 and 7340032),
 created_at timestamptz not null default now(),
 stored_at timestamptz,
 check((state='reserved' and stored_at is null) or (state<>'reserved' and stored_at is not null))
);
create index nexus_image_storage_assets_user_idx on public.nexus_image_storage_assets(user_id);
alter table public.nexus_image_storage_accounts enable row level security;
alter table public.nexus_image_storage_assets enable row level security;
revoke all on public.nexus_image_storage_accounts,public.nexus_image_storage_assets from public,anon,authenticated;
grant select,insert,update,delete on public.nexus_image_storage_accounts,public.nexus_image_storage_assets to service_role;

create function public.nexus_image_storage_reserve(p_user uuid,p_asset uuid,p_bytes bigint)
returns boolean language plpgsql security invoker set search_path='' as $$
declare total_bytes bigint; total_objects bigint;
begin
 if p_user is null or p_asset is null or p_bytes is null or p_bytes<1 or p_bytes>7340032 then return false; end if;
 insert into public.nexus_image_storage_accounts(user_id) values(p_user) on conflict do nothing;
 perform 1 from public.nexus_image_storage_accounts where user_id=p_user for update;
 if exists(select 1 from public.nexus_image_storage_assets where id=p_asset) then return false; end if;
 select coalesce(sum(bytes),0),count(*) into total_bytes,total_objects
 from public.nexus_image_storage_assets where user_id=p_user;
 if total_bytes+p_bytes>104857600 or total_objects>=50 then return false; end if;
 insert into public.nexus_image_storage_assets(id,user_id,state,bytes) values(p_asset,p_user,'reserved',p_bytes)
 on conflict do nothing;
 return found;
end $$;

create function public.nexus_image_storage_commit(p_user uuid,p_asset uuid,p_bytes bigint)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_bytes is null or p_bytes<1 or p_bytes>7340032 then return false; end if;
 perform 1 from public.nexus_image_storage_accounts where user_id=p_user for update;
 if not found then return false; end if;
 update public.nexus_image_storage_assets set state='stored',bytes=p_bytes,stored_at=now()
 where id=p_asset and user_id=p_user and state='reserved' and bytes>=p_bytes;
 return found;
end $$;

-- Use only before any upload attempt, or after authoritative confirmation that no object exists.
-- Ambiguous upload outcomes must retain their hold for reconciliation.
create function public.nexus_image_storage_release_unused(p_user uuid,p_asset uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 perform 1 from public.nexus_image_storage_accounts where user_id=p_user for update;
 if not found then return false; end if;
 delete from public.nexus_image_storage_assets where id=p_asset and user_id=p_user and state='reserved';
 return found;
end $$;
revoke all on function public.nexus_image_storage_reserve(uuid,uuid,bigint),
 public.nexus_image_storage_commit(uuid,uuid,bigint),
 public.nexus_image_storage_release_unused(uuid,uuid) from public,anon,authenticated;
grant execute on function public.nexus_image_storage_reserve(uuid,uuid,bigint),
 public.nexus_image_storage_commit(uuid,uuid,bigint),
 public.nexus_image_storage_release_unused(uuid,uuid) to service_role;


-- Read-only reconciliation inventory; no automatic deletion or hold release.
-- Apply only after the reservations draft and explicit production review.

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


-- Private, bounded image bucket; no browser upload policies.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types) values ('nexus-private-images','nexus-private-images',false,7340032,array['image/jpeg']::text[]);
