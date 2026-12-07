begin;
insert into auth.users(id) values('65000000-0000-4000-8000-000000000001');
update public.nexus_billing_environment set mode='live' where id=true;
set local role service_role;
do $$
declare u uuid:='65000000-0000-4000-8000-000000000001'; r uuid:='65000000-0000-4000-8000-000000000002'; fresh uuid:='65000000-0000-4000-8000-000000000003'; older uuid:='65000000-0000-4000-8000-000000000004'; h uuid;
begin
 if has_function_privilege('anon','public.nexus_video_mark_stale_submissions(integer)','EXECUTE') or has_function_privilege('authenticated','public.nexus_video_mark_stale_submissions(integer)','EXECUTE') then raise exception 'recovery exposed'; end if;
 perform public.nexus_billing_subscription('stale-video-ci',u,'pro','active',now(),now()+interval '1 month');
 perform public.nexus_billing_grant('stale-video-ci-credit',u,'stale-video-ci',now(),1000,false);
 if not public.nexus_video_credit_reserve(u,r,repeat('a',64),'fixture/video',500) then raise exception 'reserve'; end if;
 select hold_id into h from public.nexus_video_credit_links where user_id=u and request_id=r;
 if not public.nexus_video_job_claim(u,fresh,repeat('b',64)) or not public.nexus_video_job_claim(u,older,repeat('c',64)) then raise exception 'fixture claims'; end if;
 update public.nexus_video_jobs set updated_at=statement_timestamp()-interval '6 minutes' where user_id=u and request_id=r;
 update public.nexus_video_jobs set updated_at=statement_timestamp()-interval '7 minutes' where user_id=u and request_id=older;
 if public.nexus_video_mark_stale_submissions(0)<>0 or public.nexus_video_mark_stale_submissions(21)<>0 then raise exception 'invalid batch'; end if;
 if public.nexus_video_mark_stale_submissions(1)<>1 then raise exception 'first batch'; end if;
 if not exists(select 1 from public.nexus_video_jobs where user_id=u and request_id=older and state='unknown') then raise exception 'oldest not marked'; end if;
 if public.nexus_video_mark_stale_submissions(20)<>1 or public.nexus_video_mark_stale_submissions(20)<>0 then raise exception 'bounded idempotence'; end if;
 if not exists(select 1 from public.nexus_video_jobs where user_id=u and request_id=r and state='unknown') or not exists(select 1 from public.nexus_video_jobs where user_id=u and request_id=fresh and state='submitting') then raise exception 'state transition'; end if;
 if not exists(select 1 from public.nexus_billing_holds where id=h and actual is null and amount=500) or not exists(select 1 from public.nexus_core_chat_holds where id=h and actual is null and amount=500) then raise exception 'hold lost'; end if;
 if public.nexus_video_job_claim(u,r,repeat('a',64)) then raise exception 'duplicate submission'; end if;
 if not public.nexus_video_job_record(u,r,'stale-ci-confirmed-provider','active') then raise exception 'known provider reconciliation'; end if;
 if public.nexus_video_mark_stale_submissions(20)<>0 then raise exception 'active job changed'; end if;
end $$;
rollback;
