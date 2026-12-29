-- Apply through a reviewed Supabase migration before enabling the feature.
-- One current job per account; previous results may be saved in the existing local library.
create table if not exists public.nexus_work_jobs (
 user_id uuid primary key references auth.users(id) on delete cascade,
 id uuid not null,
 task jsonb not null check (jsonb_typeof(task) = 'object' and octet_length(task::text) <= 220000),
 status text not null check (status in ('running','completed','paused','failed','cancelled','interrupted')),
 mode text not null check (mode in ('single','remaining')),
 expires_at timestamptz not null
);
alter table public.nexus_work_jobs enable row level security;
revoke all on table public.nexus_work_jobs from public, anon, authenticated;
grant select, insert, update, delete on table public.nexus_work_jobs to service_role;
-- No client policy: all access goes through the authenticated, account-scoped server route.
