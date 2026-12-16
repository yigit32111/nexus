#!/usr/bin/env bash
set -euo pipefail
container="${NEXUS_FIXTURE_POSTGRES_ID:?Missing disposable PostgreSQL container ID}"
docker exec -i "$container" psql -U postgres -v ON_ERROR_STOP=1 <<'SQL'
create schema auth;
create table auth.users(id uuid primary key);
insert into auth.users values ('00000000-0000-4000-8000-000000000001'), ('00000000-0000-4000-8000-000000000002'), ('00000000-0000-4000-8000-000000000003');
SQL
docker exec -i "$container" psql -U postgres -v ON_ERROR_STOP=1 < docs/database/work-task-jobs.sql
docker exec -i "$container" psql -U postgres -v ON_ERROR_STOP=1 < docs/database/work-task-dispatch-claims.sql
docker exec -i "$container" psql -U postgres -v ON_ERROR_STOP=1 < tests/work-dispatch-schema.sql
docker exec -i "$container" psql -U postgres -v ON_ERROR_STOP=1 -qAt < tests/work-dispatch-claim.sql > "$RUNNER_TEMP/claim-a" &
a=$!
docker exec -i "$container" psql -U postgres -v ON_ERROR_STOP=1 -qAt < tests/work-dispatch-claim.sql > "$RUNNER_TEMP/claim-b" &
b=$!
wait "$a"
wait "$b"
test "$(cat "$RUNNER_TEMP/claim-a" "$RUNNER_TEMP/claim-b" | sort | tr -d '\n')" = "01"
docker exec -i "$container" psql -U postgres -v ON_ERROR_STOP=1 < tests/work-dispatch-checkpoint.sql
