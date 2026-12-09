-- Content-free model telemetry; server-only, no user or conversation identifiers.
create table if not exists public.nexus_model_health (
 model_id text primary key check (length(model_id) between 1 and 180),
 samples bigint not null default 0 check (samples>=0),
 successes bigint not null default 0 check (successes>=0 and successes<=samples),
 latency_ms double precision not null check (latency_ms>=0 and latency_ms<=120000),
 failure_rate double precision not null check (failure_rate>=0 and failure_rate<=1),
 updated_at timestamptz not null default now()
);
alter table public.nexus_model_health enable row level security;
revoke all on public.nexus_model_health from public, anon, authenticated;
grant select, insert, update on public.nexus_model_health to service_role;
create or replace function public.nexus_record_model_health(p_model text,p_success boolean,p_latency integer)
returns void language sql security invoker set search_path='' as $$
 insert into public.nexus_model_health as h(model_id,samples,successes,latency_ms,failure_rate,updated_at)
 select p_model,1,case when p_success then 1 else 0 end,least(p_latency,120000),case when p_success then 0 else 1 end,now()
 where p_model ~ '^[a-zA-Z0-9._-]+/[a-zA-Z0-9._:-]+$' and length(p_model)<=180 and p_latency>=0 and p_success is not null
 on conflict(model_id) do update set
 samples=h.samples+1,successes=h.successes+excluded.successes,
 latency_ms=case when h.updated_at<now()-interval '1 day' then excluded.latency_ms else h.latency_ms*0.85+excluded.latency_ms*0.15 end,
 failure_rate=case when h.updated_at<now()-interval '1 day' then excluded.failure_rate else h.failure_rate*0.85+excluded.failure_rate*0.15 end,
 updated_at=now();
$$;
revoke all on function public.nexus_record_model_health(text,boolean,integer) from public, anon, authenticated;
grant execute on function public.nexus_record_model_health(text,boolean,integer) to service_role;
