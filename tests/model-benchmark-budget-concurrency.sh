#!/usr/bin/env bash
set -euo pipefail
: "${PG_CONTAINER:?required}"
sql() { docker exec -i "$PG_CONTAINER" psql -X -U postgres -v ON_ERROR_STOP=1 -Atq -c "$1"; }
owner=00000000-0000-4000-8000-000000000001
test "$(sql "select public.nexus_benchmark_open_v1('$owner')")" = t
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
pids=()
for n in $(seq 1 8); do
  rid=$(printf '20000000-0000-4000-8000-%012d' "$n")
  case_id=$(printf '%s-%d' "$(if ((n<=4)); then echo chat; else echo math; fi)" "$(( (n-1)%4+1 ))")
  sql "select public.nexus_benchmark_reserve_v1('$owner','$rid','$case_id',100000)" > "$tmp/$n" &
  pids+=("$!")
done
for pid in "${pids[@]}"; do wait "$pid"; done
test "$(grep -hxc t "$tmp"/* | awk '{s+=$1} END{print s}')" = 1
test "$(sql "select count(*) from public.nexus_benchmark_hold_v1 where owner_id='$owner' and actual_microusd is null")" = 1
test "$(sql "select sum(reserved_microusd) from public.nexus_benchmark_hold_v1 where owner_id='$owner'")" = 100000
echo "Concurrent reservation cap passed (8 requests, one accepted)."
