begin;
insert into auth.users(id) values ('62000000-0000-4000-8000-000000000001'),('62000000-0000-4000-8000-000000000002');
insert into public.nexus_billing_environment(id,mode) values(true,'live') on conflict(id) do update set mode='live';
update public.nexus_core_limits set paid_enabled=true,user_budget_microusd=500000,global_budget_microusd=5000000 where id=true;
set local role service_role;
do $$
declare u uuid:='62000000-0000-4000-8000-000000000001'; v uuid:='62000000-0000-4000-8000-000000000002'; r uuid:='62000000-0000-4000-8000-000000000003'; a uuid;
begin
 perform public.nexus_billing_subscription('video-archive-ci',u,'pro','active',now(),now()+interval '1 month');
 perform public.nexus_billing_grant('video-archive-ci-credit',u,'video-archive-ci',now(),1000,false);
 if not public.nexus_video_credit_reserve(u,r,repeat('b',64),'fixture/video',500) then raise exception 'reserve'; end if;
 if public.nexus_video_archive_claim(u,r) is not null then raise exception 'premature claim'; end if;
 if not public.nexus_video_job_record(u,r,'archive-ci-provider','completed') then raise exception 'record'; end if;
 if public.nexus_video_archive_claim(u,r) is not null then raise exception 'unsettled claim'; end if;
 if not public.nexus_video_credit_settle(u,r,'archive-ci-provider',200) then raise exception 'settlement'; end if;
 if public.nexus_video_archive_claim(v,r) is not null then raise exception 'wrong owner claim'; end if;
 a:=public.nexus_video_archive_claim(u,r);
 if a is null or public.nexus_video_archive_claim(u,r) is not null then raise exception 'archive duplicate'; end if;
 if not public.nexus_video_storage_reserve(u,a,12) then raise exception 'storage reserve'; end if;
 if public.nexus_video_storage_reserve(v,a,12) or public.nexus_video_storage_commit(v,a,12) then raise exception 'cross account write'; end if;
 if public.nexus_video_storage_commit(u,a,13) then raise exception 'oversize commit'; end if;
 if not public.nexus_video_storage_commit(u,a,12) then raise exception 'storage commit'; end if;
 if public.nexus_video_storage_reserve(u,a,12) or public.nexus_video_storage_commit(u,a,12) then raise exception 'duplicate write'; end if;
 if not exists(select 1 from public.nexus_video_storage_assets where id=a and user_id=u and state='stored' and bytes=12) then raise exception 'missing metadata'; end if;
 for i in 1..9 loop
  if not public.nexus_video_storage_reserve(u,gen_random_uuid(),12) then raise exception 'quota early'; end if;
 end loop;
 if public.nexus_video_storage_reserve(u,gen_random_uuid(),12) then raise exception 'quota exceeded'; end if;
 if public.nexus_video_storage_reserve(v,gen_random_uuid(),50331649) then raise exception 'oversize reserve'; end if;
end $$;
rollback;
