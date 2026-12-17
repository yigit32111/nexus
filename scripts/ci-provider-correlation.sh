#!/usr/bin/env bash
set -euo pipefail
container="${NEXUS_FIXTURE_POSTGRES_ID:?Missing disposable PostgreSQL container ID}"
docker exec -i "$container" psql -U postgres -v ON_ERROR_STOP=1 <<'SQL'
create role anon;
create role authenticated;
create role service_role bypassrls;
create table public.nexus_usage_logs(id uuid primary key);
alter default privileges in schema public grant all on tables to anon,authenticated,service_role;
SQL
docker exec -i "$container" psql -U postgres -v ON_ERROR_STOP=1 < supabase/migrations/20261204155849_nexus_70_provider_generation_links.sql
docker exec -i "$container" psql -U postgres -v ON_ERROR_STOP=1 < tests/provider-correlation-schema.sql
