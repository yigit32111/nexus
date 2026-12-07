-- Manual draft; service-only read-only candidate discovery. Requires all video schemas.
begin;
create index nexus_video_jobs_poll_candidates_idx on public.nexus_video_jobs(created_at,user_id,request_id)
 where state in ('active','completed','failed','cancelled','expired');
create index nexus_video_poll_ready_idx on public.nexus_video_poll_leases(next_poll_at,user_id,request_id)
 where not stopped and lease_token is null and attempts<120;
create function public.nexus_video_poll_candidates(p_limit integer)
returns table(user_id uuid,request_id uuid)
language sql stable security invoker set search_path='' as $$
 select j.user_id,j.request_id
 from public.nexus_video_jobs j
 join public.nexus_video_credit_links c on c.user_id=j.user_id and c.request_id=j.request_id
 left join public.nexus_video_poll_leases l on l.user_id=j.user_id and l.request_id=j.request_id
 where p_limit between 1 and 10
 and j.state in ('active','completed','failed','cancelled','expired')
 and not exists(select 1 from public.nexus_video_archive_claims a where a.user_id=j.user_id and a.request_id=j.request_id)
 and (l.user_id is null or (not l.stopped and l.lease_token is null and l.attempts<120 and l.next_poll_at<=statement_timestamp()))
 order by coalesce(l.next_poll_at,j.created_at),j.user_id,j.request_id
 limit case when p_limit between 1 and 10 then p_limit else 0 end
$$;
revoke all on function public.nexus_video_poll_candidates(integer) from public,anon,authenticated;
grant execute on function public.nexus_video_poll_candidates(integer) to service_role;
commit;
