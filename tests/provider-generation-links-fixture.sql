-- Disposable CI fixture only; earlier billing fixture has no operation key.
alter table public.nexus_usage_logs add column id uuid primary key default gen_random_uuid();
