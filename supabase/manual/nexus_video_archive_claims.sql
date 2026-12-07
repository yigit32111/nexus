-- Manual draft. Requires video job, credit and storage schemas.
begin;
create table public.nexus_video_archive_claims(
 user_id uuid not null,
 request_id uuid not null,
 asset_id uuid not null unique,
 created_at timestamptz not null default now(),
 primary key(user_id,request_id),
 foreign key(user_id,request_id) references public.nexus_video_jobs(user_id,request_id) on delete restrict
);
alter table public.nexus_video_archive_claims enable row level security;
revoke all on public.nexus_video_archive_claims from public,anon,authenticated;
grant select,insert on public.nexus_video_archive_claims to service_role;
-- Only trusted server code may call after actual media screening. A claim is not a moderation verdict.
create function public.nexus_video_archive_claim(p_user uuid,p_request uuid)
returns uuid language plpgsql security invoker set search_path='' as $$
declare a uuid;
begin
 if p_user is null or p_request is null then return null; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
 if not exists(
  select 1 from public.nexus_video_jobs j
  join public.nexus_video_credit_links l on l.user_id=j.user_id and l.request_id=j.request_id
  join public.nexus_billing_holds h on h.id=l.hold_id and h.user_id=j.user_id and h.amount=l.reserved_microusd
  join public.nexus_core_chat_holds c on c.id=h.id and c.user_id=j.user_id and c.amount=h.amount
  where j.user_id=p_user and j.request_id=p_request and j.state='completed'
  and h.actual is not null and h.actual<=h.amount and c.actual=h.actual
 ) then return null; end if;
 insert into public.nexus_video_archive_claims(user_id,request_id,asset_id)
 values(p_user,p_request,gen_random_uuid()) on conflict(user_id,request_id) do nothing returning asset_id into a;
 return a;
end $$;
revoke all on function public.nexus_video_archive_claim(uuid,uuid) from public,anon,authenticated;
grant execute on function public.nexus_video_archive_claim(uuid,uuid) to service_role;
commit;
