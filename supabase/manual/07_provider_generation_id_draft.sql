-- Private correlation metadata. Do not add provider IDs to browser-readable usage logs.
-- Apply only after CI and security review. Feature flag defaults off.
begin;
create table public.nexus_provider_generation_links(
 operation_id uuid primary key references public.nexus_usage_logs(id) on delete cascade,
 provider_generation_id text not null unique check(provider_generation_id ~ '^gen-[A-Za-z0-9_-]{1,156}$'),
 created_at timestamptz not null default now()
);
alter table public.nexus_provider_generation_links enable row level security;
revoke all on public.nexus_provider_generation_links from public,anon,authenticated,service_role;
grant select,insert on public.nexus_provider_generation_links to service_role;
commit;
