-- Review and test in isolated database before rollout; not a production migration.
begin;
create table public.nexus_video_jobs (
 user_id uuid not null references auth.users(id) on delete restrict,
 request_id uuid not null,
 request_hash text not null check(request_hash ~ '^[0-9a-f]{64}$'),
 provider_job_id text unique check(provider_job_id ~ '^[-a-zA-Z0-9_]{1,180}$'),
 state text not null check(state in ('submitting','unknown','active','completed','failed','cancelled','expired')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 primary key(user_id,request_id),
 check((state in ('submitting','unknown') and provider_job_id is null) or (state in ('active','completed','failed','cancelled','expired') and provider_job_id is not null))
);
create index nexus_video_jobs_user_created_idx on public.nexus_video_jobs(user_id,created_at desc);
alter table public.nexus_video_jobs enable row level security;
revoke all on public.nexus_video_jobs from public,anon,authenticated;
grant select,insert,update on public.nexus_video_jobs to service_role;

-- A claim is not billing authorization. Caller must reserve funds separately before dispatch.
-- Repeated or ambiguous claims must never authorize a second provider submission.
create function public.nexus_video_job_claim(p_user uuid,p_request uuid,p_hash text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_user is null or p_request is null or p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then return false; end if;
 insert into public.nexus_video_jobs(user_id,request_id,request_hash,state)
 values(p_user,p_request,p_hash,'submitting') on conflict(user_id,request_id) do nothing;
 return found;
end $$;

-- No transition from unknown to submitting. An independently verified provider ID
-- may reconcile an unknown job, but a terminal job cannot regress.
create function public.nexus_video_job_record(p_user uuid,p_request uuid,p_provider text,p_state text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_user is null or p_request is null or p_provider is null or p_provider !~ '^[-a-zA-Z0-9_]{1,180}$'
 or p_state is null or p_state not in ('active','completed','failed','cancelled','expired') then return false; end if;
 update public.nexus_video_jobs set provider_job_id=p_provider,state=p_state,updated_at=now()
 where user_id=p_user and request_id=p_request
 and ((state in ('submitting','unknown') and provider_job_id is null)
 or (state='active' and provider_job_id=p_provider));
 return found;
end $$;
create function public.nexus_video_job_unknown(p_user uuid,p_request uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 update public.nexus_video_jobs set state='unknown',updated_at=now()
 where user_id=p_user and request_id=p_request and state='submitting';
 return found;
end $$;
revoke all on function public.nexus_video_job_claim(uuid,uuid,text),public.nexus_video_job_record(uuid,uuid,text,text),public.nexus_video_job_unknown(uuid,uuid) from public,anon,authenticated;
grant execute on function public.nexus_video_job_claim(uuid,uuid,text),public.nexus_video_job_record(uuid,uuid,text,text),public.nexus_video_job_unknown(uuid,uuid) to service_role;
commit;
