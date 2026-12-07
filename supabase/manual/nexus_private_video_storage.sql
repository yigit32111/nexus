-- Apply in an isolated environment before production rollout.
-- Service-only storage; all ownership checks are enforced by authenticated server routes.
begin;
create table public.nexus_video_storage_accounts (
 user_id uuid primary key references auth.users(id) on delete restrict
);
create table public.nexus_video_storage_assets (
 id uuid primary key,
 user_id uuid not null references public.nexus_video_storage_accounts(user_id) on delete restrict,
 state text not null check(state in ('reserved','stored')),
 bytes bigint not null check(bytes between 12 and 50331648),
 created_at timestamptz not null default now(),
 stored_at timestamptz,
 check((state='stored')=(stored_at is not null))
);
create index nexus_video_storage_assets_owner_idx on public.nexus_video_storage_assets(user_id,created_at desc,id);
alter table public.nexus_video_storage_accounts enable row level security;
alter table public.nexus_video_storage_assets enable row level security;
revoke all on public.nexus_video_storage_accounts,public.nexus_video_storage_assets from public,anon,authenticated;
grant select,insert,update,delete on public.nexus_video_storage_accounts,public.nexus_video_storage_assets to service_role;
create function public.nexus_video_storage_reserve(p_user uuid,p_asset uuid,p_bytes bigint)
returns boolean language plpgsql security invoker set search_path='' as $$
declare total bigint; objects bigint;
begin
 if p_user is null or p_asset is null or p_bytes is null or p_bytes not between 12 and 50331648 then return false; end if;
 insert into public.nexus_video_storage_accounts(user_id) values(p_user) on conflict do nothing;
 perform 1 from public.nexus_video_storage_accounts where user_id=p_user for update;
 select coalesce(sum(bytes),0),count(*) into total,objects from public.nexus_video_storage_assets where user_id=p_user;
 if total+p_bytes>268435456 or objects>=10 then return false; end if;
 insert into public.nexus_video_storage_assets(id,user_id,state,bytes) values(p_asset,p_user,'reserved',p_bytes) on conflict do nothing;
 return found;
end $$;
create function public.nexus_video_storage_commit(p_user uuid,p_asset uuid,p_bytes bigint)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_bytes is null or p_bytes not between 12 and 50331648 then return false; end if;
 perform 1 from public.nexus_video_storage_accounts where user_id=p_user for update;
 if not found then return false; end if;
 update public.nexus_video_storage_assets set state='stored',bytes=p_bytes,stored_at=now()
 where user_id=p_user and id=p_asset and state='reserved' and bytes>=p_bytes;
 return found;
end $$;
revoke all on function public.nexus_video_storage_reserve(uuid,uuid,bigint),public.nexus_video_storage_commit(uuid,uuid,bigint) from public,anon,authenticated;
grant execute on function public.nexus_video_storage_reserve(uuid,uuid,bigint),public.nexus_video_storage_commit(uuid,uuid,bigint) to service_role;
-- Reject any existing bucket with the same name rather than silently adopting its permissions.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('nexus-private-videos','nexus-private-videos',false,50331648,array['video/mp4']::text[]);
-- A restrictive guard prevents any pre-existing broad client policies from exposing these objects.
create policy nexus_private_video_no_client_access on storage.objects as restrictive
for all to anon,authenticated
using(bucket_id<>'nexus-private-videos') with check(bucket_id<>'nexus-private-videos');
commit;
