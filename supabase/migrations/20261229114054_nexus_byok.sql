begin;
create table public.nexus_provider_connections(
 id uuid primary key, user_id uuid not null references auth.users on delete cascade,
 provider text not null check(provider in ('openai','anthropic','gemini','openrouter','llmgateway','groq','deepseek','mistral','xai','together','fireworks','cohere')),
 label text not null check(length(label) between 1 and 60),
 last_four text not null check(length(last_four)=4),
 enabled boolean not null default true, status text not null default 'CONNECTED',
 verified_at timestamptz not null default now(), last_used_at timestamptz,
 revision uuid not null default gen_random_uuid(),
 models jsonb not null check(jsonb_array_length(models) between 1 and 200),
 budget jsonb not null default '{"daily":null,"monthly":null,"perRequest":null,"threshold":90,"paused":false}',
 unique(user_id,provider),unique(user_id,id)
);
create table public.nexus_provider_credentials(
 connection_id uuid primary key references public.nexus_provider_connections on delete cascade,
 envelope jsonb not null check(envelope ?& array['ciphertext','nonce','tag','version']),
 rotated_at timestamptz not null default now()
);
create table public.nexus_byok_usage(
 user_id uuid not null references auth.users on delete cascade, request_id uuid not null,
 connection_id uuid references public.nexus_provider_connections on delete set null,
 provider text not null, model text not null, created_at timestamptz not null default now(),
 reserved bigint check(reserved>=0), estimated bigint check(estimated>=0), reported bigint check(reported>=0),
 input_tokens bigint,output_tokens bigint,cached_tokens bigint,latency_ms integer,
 status text not null default 'pending',primary key(user_id,request_id)
);
create index nexus_byok_period on public.nexus_byok_usage(user_id,provider,created_at desc);
create index nexus_byok_recent on public.nexus_byok_usage(created_at desc);
create index nexus_byok_connection on public.nexus_byok_usage(connection_id);
create table public.nexus_byok_flags(
 id boolean primary key default true check(id),
 enabled boolean not null default true, accepting boolean not null default true,
 disabled text[] not null default '{}'
);
insert into public.nexus_byok_flags(id) values(true);
create table public.nexus_byok_audit(
 user_id uuid not null references auth.users on delete cascade,
 action text not null, provider text, success boolean not null, created_at timestamptz not null default now()
);
create index nexus_byok_audit_time on public.nexus_byok_audit(user_id,created_at desc);
do $$
declare t text;
begin
 foreach t in array array['nexus_provider_connections','nexus_provider_credentials','nexus_byok_usage','nexus_byok_flags','nexus_byok_audit'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('grant select,insert,update,delete on public.%I to service_role',t);
 end loop;
end $$;
-- All reads go through the authenticated API. No direct browser grants.
create function public.nexus_byok_connect(p_user uuid,p_id uuid,p_provider text,p_label text,
 p_last text,p_envelope jsonb,p_models jsonb,p_max integer,p_revision uuid default null)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,42));
 if not exists(select from public.nexus_byok_flags where enabled and (accepting or p_revision is not null)
   and not p_provider=any(disabled)) then return false;end if;
 if p_revision is null then
  if (select count(*) from public.nexus_provider_connections where user_id=p_user)>=least(12,p_max) then return false;end if;
  insert into public.nexus_provider_connections(id,user_id,provider,label,last_four,models)
  values(p_id,p_user,p_provider,p_label,p_last,p_models);
 else
  update public.nexus_provider_connections set models=p_models,label=p_label,last_four=p_last,
   revision=gen_random_uuid(),verified_at=now(),status='CONNECTED'
   where id=p_id and user_id=p_user and provider=p_provider and revision=p_revision;
  if not found then return false;end if;
 end if;
 insert into public.nexus_provider_credentials(connection_id,envelope) values(p_id,p_envelope)
 on conflict(connection_id) do update set envelope=excluded.envelope,rotated_at=now();
 return true;
end $$;

-- Lock the account before reading usage. Removing and reconnecting a provider
-- cannot erase this month's spend or replay the same operation.
create function public.nexus_byok_reserve(p_user uuid,p_id uuid,p_revision uuid,p_request uuid,p_model text,p_quote bigint)
returns text language plpgsql security invoker set search_path='' set timezone='UTC' as $$
declare c public.nexus_provider_connections; d bigint; m bigint; unknown_price boolean;
 dl bigint; ml bigint; rl bigint; threshold int;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,42));
 select * into c from public.nexus_provider_connections where user_id=p_user and id=p_id and enabled
  and revision=p_revision and status='CONNECTED' for update;
 if not found or not exists(select from public.nexus_byok_flags where enabled and not c.provider=any(disabled))
 or not c.models @> jsonb_build_array(jsonb_build_object('id',p_model)) then return 'CONNECTION_DISABLED';end if;
 if (select count(*) from public.nexus_byok_usage where user_id=p_user and created_at>now()-interval '1 minute')>=30
 then return 'RATE_LIMIT_EXCEEDED';end if;
 dl:=(c.budget->>'daily')::bigint; ml:=(c.budget->>'monthly')::bigint;
 rl:=(c.budget->>'perRequest')::bigint; threshold:=(c.budget->>'threshold')::int;
 select coalesce(sum(cost) filter(where created_at>=date_trunc('day',now())),0),
 coalesce(sum(cost),0),coalesce(bool_or(cost is null),false)
 into d,m,unknown_price from (
  select created_at,coalesce(reported,estimated,reserved) cost from public.nexus_byok_usage
  where user_id=p_user and provider=c.provider and created_at>=date_trunc('month',now())
 ) u;
 if (c.budget->>'paused')::boolean or (p_quote is null and coalesce(dl,ml,rl) is not null)
 or (unknown_price and coalesce(dl,ml) is not null)
 or p_quote>rl or d+p_quote>dl or m+p_quote>ml then return 'BUDGET_EXCEEDED';end if;
 insert into public.nexus_byok_usage(user_id,request_id,connection_id,model,provider,reserved)
 values(p_user,p_request,p_id,p_model,c.provider,p_quote) on conflict do nothing;
 if not found then return 'DUPLICATE';end if;
 update public.nexus_provider_connections set last_used_at=now() where id=p_id;
 if (m+p_quote)*100>=ml*threshold or (d+p_quote)*100>=dl*threshold then return 'WARN';end if;
 return 'OK';
end $$;
revoke all on function public.nexus_byok_connect(uuid,uuid,text,text,text,jsonb,jsonb,integer,uuid),
 public.nexus_byok_reserve(uuid,uuid,uuid,uuid,text,bigint) from public,anon,authenticated;
grant execute on function public.nexus_byok_connect(uuid,uuid,text,text,text,jsonb,jsonb,integer,uuid),
 public.nexus_byok_reserve(uuid,uuid,uuid,uuid,text,bigint) to service_role;
create table public.nexus_provider_preferences(
 user_id uuid primary key references auth.users on delete cascade,
 model text not null default 'auto' check(length(model)<=180)
);
alter table public.nexus_provider_preferences enable row level security;
revoke all on public.nexus_provider_preferences from public,anon,authenticated;
grant select,insert,update,delete on public.nexus_provider_preferences to service_role;

create function public.nexus_byok_summary(p_user uuid,p_since timestamptz,p_until timestamptz)
returns jsonb language sql stable security invoker set search_path='' set timezone='UTC' as $$
 with filtered as (
  select * from public.nexus_byok_usage where (p_user is null or user_id=p_user)
   and created_at>=p_since and created_at<p_until
 ), groups as (
  select created_at::date as "day",provider,model,case when p_user is not null then connection_id end as "connection",
    status,count(*) requests,sum(input_tokens) as input,sum(output_tokens) as output,sum(cached_tokens) cached,
    sum(coalesce(reported,estimated)) cost,count(*) filter(where coalesce(reported,estimated) is null) as unknown,
    sum(latency_ms) elapsed,count(latency_ms) measured
  from filtered group by 1,2,3,4,5
 )
 select jsonb_build_object('rows',coalesce((select jsonb_agg(g order by "day" desc) from groups g),'[]'::jsonb),
 'users',(select count(distinct user_id) from filtered),
 'active',(select count(*) from public.nexus_provider_connections where enabled and status='CONNECTED' and (p_user is null or user_id=p_user)),
 'connections',(select jsonb_object_agg(provider,n) from (select provider,count(*) n from public.nexus_provider_connections where enabled and (p_user is null or user_id=p_user) group by provider) a),
 'attempts',(select count(*) from public.nexus_byok_audit where action='connect' and created_at>=p_since and created_at<p_until and (p_user is null or user_id=p_user)),
 'verified',(select count(*) from public.nexus_byok_audit where action='connect' and success and created_at>=p_since and created_at<p_until and (p_user is null or user_id=p_user)))
$$;
revoke all on function public.nexus_byok_summary(uuid,timestamptz,timestamptz) from public,anon,authenticated;
grant execute on function public.nexus_byok_summary(uuid,timestamptz,timestamptz) to service_role;
commit;
