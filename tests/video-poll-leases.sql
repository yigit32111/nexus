begin;
insert into auth.users(id) values('61000000-0000-4000-8000-000000000001'),('61000000-0000-4000-8000-000000000002');
update public.nexus_billing_environment set mode='live' where id=true;
set local role service_role;
do $$
declare u uuid:='61000000-0000-4000-8000-000000000001'; v uuid:='61000000-0000-4000-8000-000000000002'; r uuid:='61000000-0000-4000-8000-000000000003'; t uuid; t2 uuid;
begin
 if has_function_privilege('authenticated','public.nexus_video_poll_claim(uuid,uuid)','EXECUTE') then raise exception 'lease exposed'; end if;
 perform public.nexus_billing_subscription('video-poll-ci',u,'pro','active',now(),now()+interval '1 month');
 perform public.nexus_billing_grant('video-poll-ci-credit',u,'video-poll-ci',now(),1000,false);
 if not public.nexus_video_credit_reserve(u,r,repeat('a',64),'fixture/video',500) then raise exception 'reserve'; end if;
 if public.nexus_video_poll_claim(u,r) is not null then raise exception 'unsubmitted job polled'; end if;
 if not public.nexus_video_job_record(u,r,'poll-ci-provider','active') then raise exception 'record'; end if;
 t:=public.nexus_video_poll_claim(u,r);
 if t is null or public.nexus_video_poll_claim(u,r) is not null or public.nexus_video_poll_claim(v,r) is not null then raise exception 'lease isolation'; end if;
 if public.nexus_video_poll_finish(u,r,gen_random_uuid(),'pending') then raise exception 'wrong token'; end if;
 if not public.nexus_video_poll_finish(u,r,t,'pending') or public.nexus_video_poll_claim(u,r) is not null then raise exception 'poll interval'; end if;
 update public.nexus_video_poll_leases set next_poll_at=clock_timestamp()-interval '1 second' where user_id=u and request_id=r;
 t2:=public.nexus_video_poll_claim(u,r);
 if t2 is null or t2=t then raise exception 'new claim'; end if;
 update public.nexus_video_poll_leases set lease_until=clock_timestamp()-interval '1 second' where user_id=u and request_id=r;
 if public.nexus_video_poll_finish(u,r,t2,'pending') or public.nexus_video_poll_claim(u,r) is not null then raise exception 'expired work retried'; end if;
 if not exists(select 1 from public.nexus_video_poll_leases where user_id=u and request_id=r and stopped) then raise exception 'ambiguous lease not stopped'; end if;
end $$;
rollback;
