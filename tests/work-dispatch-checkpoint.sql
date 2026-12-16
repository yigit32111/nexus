set role service_role;
do $$
declare affected integer;
begin
 update public.nexus_work_jobs set task='{"checkpoint":"fixture"}',dispatch_phase='ready',dispatch_cursor=1
 where user_id='00000000-0000-4000-8000-000000000001' and id='00000000-0000-4000-8000-000000000011'
 and status='running' and dispatch_phase='dispatching' and dispatch_cursor=0 and expires_at>clock_timestamp();
 get diagnostics affected = row_count;
 if affected<>1 then raise exception 'checkpoint missing'; end if;
 update public.nexus_work_jobs set status='failed'
 where user_id='00000000-0000-4000-8000-000000000001' and id='00000000-0000-4000-8000-000000000011'
 and status='running' and dispatch_phase='dispatching' and dispatch_cursor=0;
 get diagnostics affected = row_count;
 if affected<>0 then raise exception 'stale stage overwrote checkpoint'; end if;
 if not exists(select 1 from public.nexus_work_jobs where user_id='00000000-0000-4000-8000-000000000002' and dispatch_phase='ready' and dispatch_cursor=0) then raise exception 'other account changed'; end if;
end $$;
