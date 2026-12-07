-- Manual draft; validate isolated CI before any rollout.
-- A stale submission may have reached the provider. Never retry or refund it.
begin;
create function public.nexus_video_mark_stale_submissions(p_limit integer)
returns integer language plpgsql security invoker set search_path='' as $$
declare changed integer;
begin
 if p_limit is null or p_limit not between 1 and 20 then return 0; end if;
 with candidates as (
  select j.user_id,j.request_id from public.nexus_video_jobs j
  where j.state='submitting' and j.provider_job_id is null
  and j.updated_at<=statement_timestamp()-interval '5 minutes'
  order by j.updated_at,j.user_id,j.request_id
  limit p_limit for update skip locked
 )
 update public.nexus_video_jobs j set state='unknown',updated_at=statement_timestamp()
 from candidates c where j.user_id=c.user_id and j.request_id=c.request_id
 and j.state='submitting' and j.provider_job_id is null;
 get diagnostics changed=row_count;
 return changed;
end $$;
revoke all on function public.nexus_video_mark_stale_submissions(integer) from public,anon,authenticated;
grant execute on function public.nexus_video_mark_stale_submissions(integer) to service_role;
commit;
