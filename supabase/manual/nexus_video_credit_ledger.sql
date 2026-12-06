-- Video Credit Engine 2.0: review and test in isolation before rollout.
-- Requires nexus_video_job_ledger.sql and the existing tracked billing RPCs.
begin;
create table public.nexus_video_credit_links (
 user_id uuid not null,
 request_id uuid not null,
 hold_id uuid not null unique references public.nexus_billing_holds(id) on delete restrict,
 reserved_microusd bigint not null check(reserved_microusd between 1 and 5000000),
 primary key(user_id,request_id),
 foreign key(user_id,request_id) references public.nexus_video_jobs(user_id,request_id) on delete restrict
);
alter table public.nexus_video_credit_links enable row level security;
revoke all on public.nexus_video_credit_links from public,anon,authenticated;
grant select,insert on public.nexus_video_credit_links to service_role;

-- Trusted server must verify the quote, moderation and user identity first.
-- A true return is the only admission for one submission. Unknown return is not permission to retry.
create function public.nexus_video_credit_reserve(p_user uuid,p_request uuid,p_hash text,p_model text,p_amount bigint)
returns boolean language plpgsql security invoker set search_path='' as $$
declare h uuid:=gen_random_uuid();
begin
 if p_user is null or p_request is null or p_hash is null or p_hash !~ '^[0-9a-f]{64}$'
 or p_model is null or length(p_model)>180 or p_model !~ '^[a-zA-Z0-9._-]+/[a-zA-Z0-9._-]+(:[a-zA-Z0-9._-]+)?$'
 or p_amount is null or p_amount not between 1 and 5000000 then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
 if not exists(select 1 from public.nexus_billing_environment where id=true and mode='live') then return false; end if;
 if exists(select 1 from public.nexus_video_jobs where user_id=p_user and request_id=p_request) then return false; end if;
 -- Reuse subscription credits and shared core limits; extra credit is never selected automatically.
 if not public.nexus_billing_reserve_tracked(p_user,h,p_model,p_amount,false) then return false; end if;
 if not public.nexus_video_job_claim(p_user,p_request,p_hash) then
  raise exception 'video claim changed'; -- rolls back the entire hold
 end if;
 insert into public.nexus_video_credit_links(user_id,request_id,hold_id,reserved_microusd)
 values(p_user,p_request,h,p_amount);
 return true;
end $$;

-- Only final, independently verified costs tied to the correct provider job may reach this RPC.
create function public.nexus_video_credit_settle(p_user uuid,p_request uuid,p_provider text,p_actual bigint)
returns boolean language plpgsql security invoker set search_path='' as $$
declare link public.nexus_video_credit_links%rowtype;
begin
 if p_user is null or p_request is null or p_provider is null or p_actual is null or p_actual<0 then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
 select l.* into link from public.nexus_video_credit_links l
 join public.nexus_video_jobs j on j.user_id=l.user_id and j.request_id=l.request_id
 join public.nexus_billing_holds h on h.id=l.hold_id and h.user_id=l.user_id and h.amount=l.reserved_microusd
 join public.nexus_core_chat_holds c on c.id=l.hold_id and c.user_id=l.user_id and c.amount=l.reserved_microusd
 where l.user_id=p_user and l.request_id=p_request and j.provider_job_id=p_provider
 and j.state in ('completed','failed','cancelled','expired');
 if not found or p_actual>link.reserved_microusd then return false; end if;
 perform public.nexus_billing_settle_tracked(link.hold_id,p_actual);
 return true;
end $$;
revoke all on function public.nexus_video_credit_reserve(uuid,uuid,text,text,bigint),public.nexus_video_credit_settle(uuid,uuid,text,bigint) from public,anon,authenticated;
grant execute on function public.nexus_video_credit_reserve(uuid,uuid,text,text,bigint),public.nexus_video_credit_settle(uuid,uuid,text,bigint) to service_role;
commit;
