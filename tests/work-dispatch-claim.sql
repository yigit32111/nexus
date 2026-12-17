set role service_role;
with claimed as (
 update public.nexus_work_jobs set dispatch_phase='dispatching'
 where user_id='00000000-0000-4000-8000-000000000001'
 and id='00000000-0000-4000-8000-000000000011' and status='running'
 and dispatch_phase='ready' and dispatch_cursor=0
 and expires_at>clock_timestamp()+interval '55 seconds'
 returning id
) select count(*) from claimed;
