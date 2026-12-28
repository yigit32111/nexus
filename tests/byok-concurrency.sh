#!/usr/bin/env bash
set -euo pipefail
: "${PG_CONTAINER:?Disposable PostgreSQL only}"
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
docker exec -i "$PG_CONTAINER" psql -X -U postgres -v ON_ERROR_STOP=1 <<'SQL'
insert into public.nexus_provider_connections(user_id,id,provider,label,last_four,models,budget)
values ('00000000-0000-4000-8000-000000000001',gen_random_uuid(),'groq','concurrency','demo','[{"id":"mock"}]','{"daily":10,"threshold":100}');
SQL
jobs=()
for i in {1..8}; do
 docker exec "$PG_CONTAINER" psql -AtX -U postgres -v ON_ERROR_STOP=1 -c "select public.nexus_byok_reserve(user_id,id,revision,gen_random_uuid(),'mock',10) from public.nexus_provider_connections where provider='groq'" > "$dir/$i" &
 jobs+=("$!")
done
for job in "${jobs[@]}";do wait "$job";done
test "$(grep -hx WARN "$dir"/*|wc -l)" = 1
test "$(grep -hx BUDGET_EXCEEDED "$dir"/*|wc -l)" = 7
echo 'BYOK concurrent budget: one accepted, seven refused'
