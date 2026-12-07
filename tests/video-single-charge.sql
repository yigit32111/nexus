begin;
insert into auth.users(id) values('65000000-0000-4000-8000-000000000001'),('65000000-0000-4000-8000-000000000002');
update public.nexus_billing_environment set mode='live' where id=true;
set local role service_role;
do $$
declare u uuid:='65000000-0000-4000-8000-000000000001'; v uuid:='65000000-0000-4000-8000-000000000002'; a uuid:='65000000-0000-4000-8000-000000000003'; b uuid:='65000000-0000-4000-8000-000000000004'; c uuid:='65000000-0000-4000-8000-000000000005'; h text:=repeat('a',64);
begin
 perform public.nexus_billing_subscription('video-serial-u',u,'pro','active',now(),now()+interval '1 month');
 perform public.nexus_billing_subscription('video-serial-v',v,'pro','active',now(),now()+interval '1 month');
 perform public.nexus_billing_grant('video-serial-credit-u',u,'video-serial-u',now(),1000,false);
 perform public.nexus_billing_grant('video-serial-credit-v',v,'video-serial-v',now(),1000,false);
 if not public.nexus_video_credit_reserve(u,a,h,'fixture/video',100) then raise exception 'first reserve'; end if;
 if public.nexus_video_credit_reserve(v,b,h,'fixture/video',100) or public.nexus_video_credit_reserve(u,c,h,'fixture/video',100) then raise exception 'second outstanding reserve'; end if;
 if not public.nexus_video_job_unknown(u,a) then raise exception 'unknown'; end if;
 if public.nexus_video_credit_reserve(v,b,h,'fixture/video',100) then raise exception 'unknown bypass'; end if;
 if not public.nexus_video_job_record(u,a,'serial-ci-provider','completed') then raise exception 'terminal'; end if;
 if public.nexus_video_credit_reserve(v,b,h,'fixture/video',100) then raise exception 'unsettled terminal bypass'; end if;
 if not public.nexus_video_credit_settle(u,a,'serial-ci-provider',50) then raise exception 'settle'; end if;
 if not public.nexus_video_credit_reserve(v,b,h,'fixture/video',100) then raise exception 'settled slot not available'; end if;
 if public.nexus_video_credit_reserve(u,c,h,'fixture/video',100) then raise exception 'second slot'; end if;
 if exists(select 1 from public.nexus_video_jobs where user_id=u and request_id=c) then raise exception 'denied job persisted'; end if;
 if has_function_privilege('anon','public.nexus_video_credit_reserve(uuid,uuid,text,text,bigint)','EXECUTE') or has_function_privilege('authenticated','public.nexus_video_credit_reserve(uuid,uuid,text,text,bigint)','EXECUTE') then raise exception 'exposed'; end if;
 -- Verify that multiple settled videos consume the same subscription grant,
 -- not a separate video allowance or an automatic top-up.
 if not public.nexus_video_job_record(v,b,'serial-ci-provider-v','completed') or not public.nexus_video_credit_settle(v,b,'serial-ci-provider-v',100) then raise exception 'second settlement'; end if;
 perform public.nexus_billing_grant('video-serial-extra-u',u,null,now(),5000,false);
 if not public.nexus_video_credit_reserve(u,c,h,'fixture/video',950) then raise exception 'remaining subscription balance denied'; end if;
 if not public.nexus_video_job_record(u,c,'serial-ci-provider-c','completed') or not public.nexus_video_credit_settle(u,c,'serial-ci-provider-c',950) then raise exception 'remaining balance settlement'; end if;
 if public.nexus_video_credit_reserve(u,'65000000-0000-4000-8000-000000000006',h,'fixture/video',1) then raise exception 'exhausted subscription or automatic top-up'; end if;
 if not exists(select 1 from public.nexus_billing_grants where source='video-serial-credit-u' and spent=1000 and held=0) then raise exception 'subscription balance mismatch'; end if;
 if not exists(select 1 from public.nexus_billing_grants where source='video-serial-extra-u' and spent=0 and held=0) then raise exception 'extra credit consumed'; end if;
end $$;
rollback;
