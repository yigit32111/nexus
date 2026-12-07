-- Manual draft; requires the video job ledger. No scheduler is installed.
begin;
create table public.nexus_video_poll_leases (
 user_id uuid not null,
 request_id uuid not null,
 lease_token uuid,
 lease_until timestamptz,
 next_poll_at timestamptz not null default now(),
 attempts integer not null default 0 check(attempts between 0 and 120),
 stopped boolean not null default false,
 primary key(user_id,request_id),
 foreign key(user_id,request_id) references public.nexus_video_jobs(user_id,request_id) on delete restrict,
 check((lease_token is null)=(lease_until is null))
);
alter table public.nexus_video_poll_leases enable row level security;
revoke all on public.nexus_video_poll_leases from public,anon,authenticated;
grant select,insert,update on public.nexus_video_poll_leases to service_role;
create function public.nexus_video_poll_claim(p_user uuid,p_request uuid)
returns uuid language plpgsql security invoker set search_path='' as $$
declare token uuid:=gen_random_uuid();
begin
 if not exists(select 1 from public.nexus_video_jobs j join public.nexus_video_credit_links l using(user_id,request_id)
 where j.user_id=p_user and j.request_id=p_request and j.state in ('active','completed','failed','cancelled','expired')) then return null; end if;
 insert into public.nexus_video_poll_leases(user_id,request_id) values(p_user,p_request) on conflict do nothing;
 -- Expired ambiguous work is stopped, not automatically reclaimed.
 update public.nexus_video_poll_leases set stopped=true where user_id=p_user and request_id=p_request and lease_until<=clock_timestamp();
 update public.nexus_video_poll_leases set lease_token=token,lease_until=clock_timestamp()+interval '120 seconds',attempts=attempts+1
 where user_id=p_user and request_id=p_request and not stopped and lease_token is null and attempts<120 and next_poll_at<=clock_timestamp();
 if not found then return null; end if;
 return token;
end $$;
create function public.nexus_video_poll_finish(p_user uuid,p_request uuid,p_token uuid,p_outcome text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_outcome is null or p_outcome not in ('pending','cost_pending','saved','failed','blocked','cost_review','archive_unresolved','unavailable','missing') then return false; end if;
 update public.nexus_video_poll_leases set lease_token=null,lease_until=null,
 stopped=(attempts>=120 or p_outcome not in ('pending','cost_pending')),
 next_poll_at=clock_timestamp()+case when p_outcome='pending' then interval '30 seconds' else interval '120 seconds' end
 where user_id=p_user and request_id=p_request and lease_token=p_token and lease_until>clock_timestamp() and not stopped;
 return found;
end $$;
revoke all on function public.nexus_video_poll_claim(uuid,uuid),public.nexus_video_poll_finish(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.nexus_video_poll_claim(uuid,uuid),public.nexus_video_poll_finish(uuid,uuid,uuid,text) to service_role;
commit;
