-- Disposable CI fixture; transaction rolls back all test credits and accounts.
begin;
insert into auth.users(id) values ('60000000-0000-4000-8000-000000000001'),('60000000-0000-4000-8000-000000000002');
update public.nexus_billing_environment set mode='live' where id=true;
set local role service_role;
do $$
declare
 u uuid:='60000000-0000-4000-8000-000000000001';
 v uuid:='60000000-0000-4000-8000-000000000002';
 a uuid:='60000000-0000-4000-8000-000000000003';
 b uuid:='60000000-0000-4000-8000-000000000004';
 h uuid; fingerprint text:=repeat('a',64);
begin
 if has_function_privilege('authenticated','public.nexus_video_credit_reserve(uuid,uuid,text,text,bigint)','EXECUTE') or has_table_privilege('authenticated','public.nexus_video_credit_links','SELECT') then raise exception 'video credit exposed'; end if;
 perform public.nexus_billing_subscription('video-ci',u,'pro','active',now(),now()+interval '1 month');
 perform public.nexus_billing_grant('video-ci-monthly',u,'video-ci',now(),1000,false);
 perform public.nexus_billing_grant('video-ci-extra',u,null,now(),5000,false);
 if not public.nexus_video_credit_reserve(u,a,fingerprint,'fixture/video',700) then raise exception 'reservation failed'; end if;
 if public.nexus_video_credit_reserve(u,a,fingerprint,'fixture/video',100) then raise exception 'duplicate reservation'; end if;
 if public.nexus_video_credit_reserve(u,b,fingerprint,'fixture/video',400) then raise exception 'overspend or unapproved extra credit'; end if;
 if exists(select 1 from public.nexus_video_jobs where user_id=u and request_id=b) then raise exception 'unfunded job created'; end if;
 select hold_id into strict h from public.nexus_video_credit_links where user_id=u and request_id=a;
 if public.nexus_video_credit_settle(u,a,'fixture-job',0) then raise exception 'premature settlement'; end if;
 if not public.nexus_video_job_record(u,a,'fixture-job','active') then raise exception 'record failed'; end if;
 if public.nexus_video_credit_settle(u,a,'fixture-job',0) then raise exception 'active job settled'; end if;
 if not public.nexus_video_job_record(u,a,'fixture-job','completed') then raise exception 'terminal update failed'; end if;
 if public.nexus_video_credit_settle(v,a,'fixture-job',100) or public.nexus_video_credit_settle(u,a,'other-job',100) or public.nexus_video_credit_settle(u,a,'fixture-job',701) then raise exception 'wrong owner, provider or amount settled'; end if;
 if not exists(select 1 from public.nexus_billing_holds where id=h and actual is null) then raise exception 'hold lost'; end if;
 if not public.nexus_video_credit_settle(u,a,'fixture-job',200) or not public.nexus_video_credit_settle(u,a,'fixture-job',200) then raise exception 'settlement failed'; end if;
 if not exists(select 1 from public.nexus_billing_grants where source='video-ci-monthly' and held=0 and spent=200) or not exists(select 1 from public.nexus_core_chat_holds where id=h and actual=200) then raise exception 'settlement not atomic/idempotent'; end if;
 if not exists(select 1 from public.nexus_billing_grants where source='video-ci-extra' and held=0 and spent=0) then raise exception 'extra credit touched'; end if;
 if not public.nexus_video_credit_reserve(u,b,fingerprint,'fixture/video',400) then raise exception 'unused credit not released'; end if;
end $$;
rollback;
