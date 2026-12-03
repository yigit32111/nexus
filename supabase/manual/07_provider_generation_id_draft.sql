-- Additive, nullable metadata; existing usage rows remain unchanged.
-- Apply after CI before enabling NEXUS_PROVIDER_GENERATION_LOG_ENABLED.
begin;
alter table public.nexus_usage_logs
 add column provider_generation_id text
 check(provider_generation_id is null or (provider='OPENROUTER' and provider_generation_id ~ '^gen-[A-Za-z0-9_-]{1,156}$'));
create unique index nexus_usage_openrouter_generation_unique
 on public.nexus_usage_logs(provider_generation_id) where provider_generation_id is not null;
commit;
