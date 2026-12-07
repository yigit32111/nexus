begin;
insert into auth.users(id) values('63000000-0000-4000-8000-000000000001');
update public.nexus_billing_environment set mode='live' where id=true;
set local role service_role;
do $$
declare u uuid:='63000000-0000-4000-8000-000000000001'; r uuid:='63000000-0000-4000-8000-000000000002'; t uuid;
begin
 if has_function_privilege('authenticated','public.nexus_video_poll_candidates(integer)','EXECUTE') or has_function_privilege('anon','public.nexus_video_poll_candidates(integer)','EXECUTE') then raise exception 'candidate exposed'; end if;
 perform public.nexus_billing_subscription('video-queue-ci',u,'pro','active',now(),now()+interval '1 month');
 perform public.nexus_billing_grant('video-queue-ci-credit',u,'video-queue-ci',now(),1000,false);
 if not public.nexus_video_credit_reserve(u,r,repeat('a',64),'fixture/video',500) then raise exception 'reserve'; end if;
 if exists(select 1 from public.nexus_video_poll_candidates(10) where user_id=u) then raise exception 'unsubmitted candidate'; end if;
 if not public.nexus_video_job_record(u,r,'queue-ci-provider','active') then raise exception 'record'; end if;
 if not exists(select 1 from public.nexus_video_poll_candidates(10) where user_id=u and request_id=r) then raise exception 'missing new candidate'; end if;
 if exists(select 1 from public.nexus_video_poll_candidates(11)) or exists(select 1 from public.nexus_video_poll_candidates(null)) then raise exception 'invalid limit'; end if;
 t:=public.nexus_video_poll_claim(u,r);
 if t is null then raise exception 'claim'; end if;
 if exists(select 1 from public.nexus_video_poll_candidates(10) where user_id=u) then raise exception 'leased candidate'; end if;
 if not public.nexus_video_poll_finish(u,r,t,'pending') then raise exception 'finish'; end if;
 if exists(select 1 from public.nexus_video_poll_candidates(10) where user_id=u) then raise exception 'cooldown candidate'; end if;
 update public.nexus_video_poll_leases set next_poll_at=statement_timestamp()-interval '1 second' where user_id=u and request_id=r;
 if not exists(select 1 from public.nexus_video_poll_candidates(10) where user_id=u and request_id=r) then raise exception 'missing due candidate'; end if;
 t:=public.nexus_video_poll_claim(u,r);
 update public.nexus_video_poll_leases set lease_until=statement_timestamp()-interval '1 second' where user_id=u and request_id=r;
 if exists(select 1 from public.nexus_video_poll_candidates(10) where user_id=u) then raise exception 'expired ambiguous candidate'; end if;
 update public.nexus_video_poll_leases set lease_token=null,lease_until=null,stopped=true where user_id=u and request_id=r;
 if exists(select 1 from public.nexus_video_poll_candidates(10) where user_id=u) then raise exception 'stopped candidate'; end if;
end $$;
rollback;
