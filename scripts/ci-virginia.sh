#!/usr/bin/env bash
# No external database URLs. Create two throwaway DBs on the CI service.
set -euo pipefail
container=${PG_CONTAINER:?isolated pgvector container required}
source_db="fixture_$$_before"
dest_db="fixture_$$_after"
for db in "$source_db" "$dest_db";do docker exec "$container" createdb -U postgres "$db";done
psql_test(){ docker exec -i "$container" psql -qX -U postgres -v ON_ERROR_STOP=1 -d "$1"; }
psql_test "$source_db" < tests/virginia-fixture.sql
for migration in supabase/migrations/*.sql;do
 echo "Applying $migration"
 if grep -qi "^begin;" "$migration"; then
  psql_test "$source_db" < "$migration"
 else
  { echo "begin;"; cat "$migration"; echo; echo "commit;"; } | psql_test "$source_db"
 fi
done
psql_test "$source_db" < tests/virginia-assert.sql
psql_test "$source_db" < tests/usage-windows.sql
psql_test "$source_db" < tests/manual-cache.sql
psql_test "$source_db" < tests/contributions.sql
psql_test "$source_db" < tests/free-model-trial.sql
docker exec "$container" pg_dump -U postgres --no-owner "$source_db" | psql_test "$dest_db"
psql_test "$dest_db" < tests/virginia-assert.sql
echo "Empty bootstrap, retention, BYOK defaults, grants and restore passed"
