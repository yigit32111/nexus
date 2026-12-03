#!/usr/bin/env bash
set -euo pipefail
: "${PG_CONTAINER:?CI postgres container required}"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
pids=()
for i in $(seq 1 20); do
  (docker exec "$PG_CONTAINER" psql -X -v ON_ERROR_STOP=1 -U postgres -Atc "set role service_role; select public.nexus_image_storage_reserve('00000000-0000-4000-8000-000000000003',gen_random_uuid(),7340032);" > "$tmp/$i") &
  pids+=("$!")
done
for pid in "${pids[@]}"; do wait "$pid"; done
accepted=$(grep -hxc 't' "$tmp/"* | awk '{s+=$1} END {print s+0}')
rejected=$(grep -hxc 'f' "$tmp/"* | awk '{s+=$1} END {print s+0}')
test "$accepted" = 14
test "$rejected" = 6
bytes=$(docker exec "$PG_CONTAINER" psql -X -v ON_ERROR_STOP=1 -U postgres -Atc "select sum(bytes) from public.nexus_image_storage_assets where user_id='00000000-0000-4000-8000-000000000003';")
test "$bytes" = 102760448
printf 'OK image concurrency: %s accepted, %s refused, %s reserved bytes\n' "$accepted" "$rejected" "$bytes"
