set local search_path=pg_catalog,public,extensions;
set local check_function_bodies=off;
CREATE OR REPLACE FUNCTION public.nexus_admin_counts()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 with paying as (
 select distinct g.user_id from public.nexus_billing_grants g join public.nexus_billing_subscriptions s on s.id=g.subscription
 where not g.refunded and g.starts_at<=now() and g.ends_at>now() and s.status in('active','cancelled') and coalesce(s.ends_at,'infinity')>now())
 select jsonb_build_object('online',(select count(*) from public.nexus_presence where seen_at>=now()-interval '2 minutes'),
 'pro',count(p.user_id),'free',count(*)-count(p.user_id),
 'tokens',(select coalesce(sum(coalesce(prompt_tokens,0)::bigint+coalesce(completion_tokens,0)),0)::text from public.nexus_usage_logs))
 from auth.users u left join paying p on p.user_id=u.id where u.deleted_at is null
$function$;
revoke all on function public.nexus_admin_counts() from public,anon,authenticated,service_role;
grant execute on function public.nexus_admin_counts() to service_role;
CREATE OR REPLACE FUNCTION public.nexus_benchmark_open_v1(p_owner uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if p_owner is null then return false; end if;
 insert into public.nexus_benchmark_grant_v1(owner_id,expires_at) values(p_owner,now()+interval '15 minutes') on conflict(owner_id) do nothing;
 return found;
end $function$;
revoke all on function public.nexus_benchmark_open_v1(uuid) from public,anon,authenticated,service_role;
grant execute on function public.nexus_benchmark_open_v1(uuid) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_benchmark_reserve_v1(p_owner uuid, p_request uuid, p_case text, p_amount bigint)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare g public.nexus_benchmark_grant_v1%rowtype; used bigint; n bigint; pending bigint;
begin
 if p_owner is null or p_request is null or p_case is null or p_case !~ '^(chat|math|logic|code|context|instruction)-[1-4]$' or p_amount is null or p_amount<1 or p_amount>300000 then return false; end if;
 select * into g from public.nexus_benchmark_grant_v1 where owner_id=p_owner for update;
 if not found or g.blocked or g.revoked_at is not null or g.expires_at<=clock_timestamp() then return false; end if;
 select coalesce(sum(coalesce(actual_microusd,reserved_microusd)),0),count(*),count(*) filter(where actual_microusd is null)
 into used,n,pending from public.nexus_benchmark_hold_v1 where owner_id=p_owner;
 -- A lost provider response or unresolved charge blocks every further request. No automatic release.
 if pending>0 or n>=24 or used+p_amount>300000 then return false; end if;
 insert into public.nexus_benchmark_hold_v1(request_id,owner_id,case_id,reserved_microusd) values(p_request,p_owner,p_case,p_amount) on conflict do nothing;
 return found;
end $function$;
revoke all on function public.nexus_benchmark_reserve_v1(uuid, uuid, text, bigint) from public,anon,authenticated,service_role;
grant execute on function public.nexus_benchmark_reserve_v1(uuid, uuid, text, bigint) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_benchmark_revoke_v1(p_owner uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 update public.nexus_benchmark_grant_v1 set revoked_at=now() where owner_id=p_owner and revoked_at is null;
 return found;
end $function$;
revoke all on function public.nexus_benchmark_revoke_v1(uuid) from public,anon,authenticated,service_role;
grant execute on function public.nexus_benchmark_revoke_v1(uuid) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_benchmark_settle_v1(p_owner uuid, p_request uuid, p_actual bigint)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare h public.nexus_benchmark_hold_v1%rowtype;
begin
 if p_actual is null or p_actual<0 or p_actual>1000000000000 then return false; end if;
 perform 1 from public.nexus_benchmark_grant_v1 where owner_id=p_owner for update;
 if not found then return false; end if;
 select * into h from public.nexus_benchmark_hold_v1 where owner_id=p_owner and request_id=p_request for update;
 if not found then return false; end if;
 if h.actual_microusd is not null then return h.actual_microusd=p_actual; end if;
 update public.nexus_benchmark_hold_v1 set actual_microusd=p_actual where owner_id=p_owner and request_id=p_request;
 -- Never hide an overcharge; stop the campaign instead. An external provider-side cap is still required.
 if p_actual>h.reserved_microusd then update public.nexus_benchmark_grant_v1 set blocked=true where owner_id=p_owner; end if;
 return true;
end $function$;
revoke all on function public.nexus_benchmark_settle_v1(uuid, uuid, bigint) from public,anon,authenticated,service_role;
grant execute on function public.nexus_benchmark_settle_v1(uuid, uuid, bigint) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_billing_balance(p_user uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
 with valid as (
 select g.* from nexus_billing_grants g left join nexus_billing_subscriptions s on s.id=g.subscription
 where g.user_id=p_user and not g.refunded and g.starts_at<=now() and (g.ends_at is null or g.ends_at>now()) and
 (g.subscription is null or (s.status in ('active','cancelled') and (s.ends_at is null or s.ends_at>now()))))
 select jsonb_build_object('pro',count(*) filter(where subscription is not null)>0,
 'monthly',coalesce(sum(greatest(0,amount-held-spent)) filter(where subscription is not null),0),
 'extra',coalesce(sum(greatest(0,amount-held-spent)) filter(where subscription is null),0),
 'pending',(select coalesce(sum(amount),0) from nexus_billing_holds where user_id=p_user and actual is null)) from valid
$function$;
revoke all on function public.nexus_billing_balance(uuid) from public,anon,authenticated,service_role;
grant execute on function public.nexus_billing_balance(uuid) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_billing_checkout_lock(p_user uuid, p_token uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
 insert into nexus_billing_checkouts values(p_user,p_token,now()+interval '16 minutes')
 on conflict(user_id) do update set token=excluded.token,expires_at=excluded.expires_at where nexus_billing_checkouts.expires_at<now();
 return found;
end $function$;
revoke all on function public.nexus_billing_checkout_lock(uuid, uuid) from public,anon,authenticated,service_role;
grant execute on function public.nexus_billing_checkout_lock(uuid, uuid) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_billing_grant(p_source text, p_user uuid, p_sub text, p_start timestamp with time zone, p_amount bigint, p_refund boolean)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
 insert into nexus_billing_grants(source,user_id,subscription,starts_at,ends_at,amount,refunded)
 values(p_source,p_user,p_sub,p_start,case when p_sub is not null then p_start+interval '1 month' end,p_amount,p_refund)
 on conflict(source) do update set refunded=nexus_billing_grants.refunded or excluded.refunded,
 amount=least(nexus_billing_grants.amount,excluded.amount)
 where nexus_billing_grants.user_id=excluded.user_id;
end $function$;
revoke all on function public.nexus_billing_grant(text, uuid, text, timestamp with time zone, bigint, boolean) from public,anon,authenticated,service_role;
grant execute on function public.nexus_billing_grant(text, uuid, text, timestamp with time zone, bigint, boolean) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_billing_mode(p_mode text)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
 insert into nexus_billing_environment(mode) values(p_mode) on conflict(id) do nothing;
 return exists(select 1 from nexus_billing_environment where mode=p_mode);
end $function$;
revoke all on function public.nexus_billing_mode(text) from public,anon,authenticated,service_role;
grant execute on function public.nexus_billing_mode(text) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_billing_reserve(p_user uuid, p_request uuid, p_model text, p_amount bigint, p_extra boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare b jsonb; grant_row record; remaining bigint:=p_amount; portion bigint;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
 -- Unknown provider costs remain held until a verified settlement.
 b:=nexus_billing_balance(p_user);
 if p_amount is null or p_amount not between 1 and 5000000 or not (b->>'pro')::boolean
 or (b->>'monthly')::bigint + (case when p_extra then (b->>'extra')::bigint else 0 end) < p_amount then return false; end if;
 if not public.nexus_reserve_request(p_user,'chat',p_amount) then return false; end if;
 insert into nexus_billing_holds(id,user_id,model,amount) values(p_request,p_user,p_model,p_amount);
 for grant_row in select g.* from nexus_billing_grants g left join nexus_billing_subscriptions s on s.id=g.subscription
 where g.user_id=p_user and not g.refunded and g.starts_at<=now() and coalesce(g.ends_at,'infinity')>now()
 and ((p_extra and g.subscription is null) or (s.status in ('active','cancelled') and coalesce(s.ends_at,'infinity')>now()))
 order by g.ends_at asc nulls last,g.source for update of g loop
 portion:=least(remaining,greatest(0,grant_row.amount-grant_row.held-grant_row.spent));
 if portion>0 then
 insert into nexus_billing_parts values(p_request,grant_row.source,portion);
 update nexus_billing_grants set held=held+portion where source=grant_row.source;
 remaining:=remaining-portion;
 end if;
 exit when remaining=0;
 end loop;
 if remaining<>0 then raise exception 'reservation changed'; end if;
 return true;
end $function$;
revoke all on function public.nexus_billing_reserve(uuid, uuid, text, bigint, boolean) from public,anon,authenticated,service_role;
grant execute on function public.nexus_billing_reserve(uuid, uuid, text, bigint, boolean) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_billing_reserve_tracked(p_user uuid, p_request uuid, p_model text, p_amount bigint, p_extra boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if not public.nexus_billing_reserve(p_user,p_request,p_model,p_amount,p_extra) then return false; end if;
  insert into public.nexus_core_chat_holds(id,user_id,day,amount)
    values(p_request,p_user,(transaction_timestamp() at time zone 'UTC')::date,p_amount);
  return true;
end $function$;
revoke all on function public.nexus_billing_reserve_tracked(uuid, uuid, text, bigint, boolean) from public,anon,authenticated,service_role;
grant execute on function public.nexus_billing_reserve_tracked(uuid, uuid, text, bigint, boolean) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_billing_settle(p_request uuid, p_actual bigint)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare h nexus_billing_holds%rowtype; part record; remaining bigint:=p_actual; used bigint;
begin
 select * into strict h from nexus_billing_holds where id=p_request for update;
 if h.actual is not null then
 if h.actual<>p_actual then raise exception 'settlement conflict'; end if;
 return;
 end if;
 if p_actual is null or p_actual<0 then raise exception 'invalid usage'; end if;
 for part in select p.* from nexus_billing_parts p join nexus_billing_grants g using(source)
 where request_id=p_request order by g.ends_at asc nulls last,g.source loop
 used:=least(remaining,part.amount);
 update nexus_billing_grants set held=held-part.amount,spent=spent+used where source=part.source;
 remaining:=remaining-used;
 end loop;
 -- Record upstream cost in full. The customer pays at most the authorized reservation.
 update nexus_billing_holds set actual=p_actual where id=p_request;
end $function$;
revoke all on function public.nexus_billing_settle(uuid, bigint) from public,anon,authenticated,service_role;
grant execute on function public.nexus_billing_settle(uuid, bigint) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_billing_settle_tracked(p_request uuid, p_actual bigint)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare u uuid;
begin
  select user_id into strict u from public.nexus_core_chat_holds where id=p_request;
  perform pg_advisory_xact_lock(hashtextextended(u::text,0));
  perform public.nexus_billing_settle(p_request,p_actual);
  perform public.nexus_core_chat_settle(p_request,p_actual);
end $function$;
revoke all on function public.nexus_billing_settle_tracked(uuid, bigint) from public,anon,authenticated,service_role;
grant execute on function public.nexus_billing_settle_tracked(uuid, bigint) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_billing_subscription(p_id text, p_user uuid, p_offer text, p_status text, p_updated timestamp with time zone, p_end timestamp with time zone)
 RETURNS void
 LANGUAGE sql
 SET search_path TO 'public'
AS $function$
 insert into nexus_billing_subscriptions values(p_id,p_user,p_status,p_offer,p_updated,p_end)
 on conflict(id) do update set status=excluded.status,offer=excluded.offer,updated_at=excluded.updated_at,ends_at=excluded.ends_at
 where nexus_billing_subscriptions.user_id=excluded.user_id and nexus_billing_subscriptions.updated_at<=excluded.updated_at
$function$;
revoke all on function public.nexus_billing_subscription(text, uuid, text, text, timestamp with time zone, timestamp with time zone) from public,anon,authenticated,service_role;
grant execute on function public.nexus_billing_subscription(text, uuid, text, text, timestamp with time zone, timestamp with time zone) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_canvas_snapshot_write(p_user uuid, p_expected bigint, p_doc jsonb)
 RETURNS bigint
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare next_revision bigint;
begin
 if p_user is null or p_expected is null or p_expected not between 0 and 9007199254740990 then return null; end if;
 if p_doc='null'::jsonb then p_doc:=null; end if;
 if p_doc is not null then
  if jsonb_typeof(p_doc)<>'object' or octet_length(p_doc::text)>2200000 then return null; end if;
  if (p_doc - array['title','language','content','versions','activeVersionIndex']::text[])<>'{}'::jsonb
   or jsonb_typeof(p_doc->'title') is distinct from 'string'
   or char_length(p_doc->>'title')>512
   or jsonb_typeof(p_doc->'language') is distinct from 'string'
   or char_length(p_doc->>'language')>64
   or jsonb_typeof(p_doc->'content') is distinct from 'string'
   or octet_length(p_doc->>'content')>524288
   or jsonb_typeof(p_doc->'versions') is distinct from 'array'
   or jsonb_typeof(p_doc->'activeVersionIndex') is distinct from 'number'
   or coalesce(p_doc->>'activeVersionIndex','') !~ '^[0-9]{1,2}$' then return null; end if;
  if jsonb_array_length(p_doc->'versions') not between 1 and 20
   or (p_doc->>'activeVersionIndex')::integer>=jsonb_array_length(p_doc->'versions') then return null; end if;
  if exists(select 1 from jsonb_array_elements(p_doc->'versions') with ordinality as r(v,n)
   where jsonb_typeof(v)<>'object'
    or (v - array['id','label','content','createdAt']::text[])<>'{}'::jsonb
    or jsonb_typeof(v->'id') is distinct from 'string'
    or coalesce(v->>'id','') !~ '^[A-Za-z0-9_-]{1,128}$'
    or jsonb_typeof(v->'label') is distinct from 'string'
    or coalesce(v->>'label','')<>('v'||n::text)
    or jsonb_typeof(v->'content') is distinct from 'string'
    or jsonb_typeof(v->'createdAt') is distinct from 'number'
    or coalesce(v->>'createdAt','') !~ '^[0-9]{1,16}$'
  ) then return null; end if;
  if exists(select 1 from jsonb_array_elements(p_doc->'versions') as r(v) group by v->>'id' having count(*)>1)
   or (select coalesce(sum(octet_length(v->>'content')),0) from jsonb_array_elements(p_doc->'versions') as r(v))>524288 then return null; end if;
 end if;
 if p_expected=0 then
  insert into public.nexus_canvas_snapshots(user_id,revision,doc) values(p_user,1,p_doc)
  on conflict(user_id) do nothing returning revision into next_revision;
 else
  update public.nexus_canvas_snapshots set revision=revision+1,doc=p_doc,updated_at=now()
  where user_id=p_user and revision=p_expected returning revision into next_revision;
 end if;
 return next_revision;
end $function$;
revoke all on function public.nexus_canvas_snapshot_write(uuid, bigint, jsonb) from public,anon,authenticated,service_role;
grant execute on function public.nexus_canvas_snapshot_write(uuid, bigint, jsonb) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_claim_developer_benchmark_v1(p_owner uuid, p_lease uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare n integer;
begin
 update public.nexus_developer_access_v1
 set lease_id=p_lease,lease_until=now()+interval '45 seconds',last_run_at=now(),last_status='running'
 where owner_id=p_owner and enabled_until>now()
 and (last_run_at is null or last_run_at<=now()-interval '60 seconds')
 and (lease_until is null or lease_until<=now());
 get diagnostics n=row_count;
 return n=1;
end;
$function$;
revoke all on function public.nexus_claim_developer_benchmark_v1(uuid, uuid) from public,anon,authenticated,service_role;
grant execute on function public.nexus_claim_developer_benchmark_v1(uuid, uuid) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_core_chat_remaining(p_user uuid)
 RETURNS bigint
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select greatest(0,least(c.user_budget_microusd-coalesce(sum(d.reserved_microusd) filter (where d.user_id=p_user),0),
    c.global_budget_microusd-coalesce(sum(d.reserved_microusd),0)))::bigint
  from public.nexus_core_limits c left join public.nexus_core_daily d
    on d.day=(transaction_timestamp() at time zone 'UTC')::date
  where c.id=true group by c.user_budget_microusd,c.global_budget_microusd
$function$;
revoke all on function public.nexus_core_chat_remaining(uuid) from public,anon,authenticated,service_role;
grant execute on function public.nexus_core_chat_remaining(uuid) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_core_chat_reserve(p_user uuid, p_request uuid, p_amount bigint)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if p_request is null or p_amount is null or p_amount <= 0 then return false; end if;
  if not public.nexus_reserve_request(p_user,'chat',p_amount) then return false; end if;
  insert into public.nexus_core_chat_holds(id,user_id,day,amount)
  values(p_request,p_user,(transaction_timestamp() at time zone 'UTC')::date,p_amount);
  return true;
end $function$;
revoke all on function public.nexus_core_chat_reserve(uuid, uuid, bigint) from public,anon,authenticated,service_role;
grant execute on function public.nexus_core_chat_reserve(uuid, uuid, bigint) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_core_chat_settle(p_request uuid, p_actual bigint)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare h public.nexus_core_chat_holds%rowtype;
begin
  if p_actual is null or p_actual < 0 or p_actual > 1000000000000 then raise exception 'invalid usage'; end if;
  perform 1 from public.nexus_core_limits where id = true for update;
  select * into strict h from public.nexus_core_chat_holds where id=p_request for update;
  if h.actual is not null then
    if h.actual <> p_actual then raise exception 'settlement conflict'; end if;
    return;
  end if;
  update public.nexus_core_daily set reserved_microusd=reserved_microusd-h.amount+p_actual
    where day=h.day and user_id=h.user_id and reserved_microusd>=h.amount;
  if not found then raise exception 'missing reservation'; end if;
  update public.nexus_core_chat_holds set actual=p_actual where id=p_request;
end $function$;
revoke all on function public.nexus_core_chat_settle(uuid, bigint) from public,anon,authenticated,service_role;
grant execute on function public.nexus_core_chat_settle(uuid, bigint) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_core_owner_chat_remaining(p_user uuid)
 RETURNS bigint
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select greatest(0,c.global_budget_microusd-coalesce(sum(d.reserved_microusd),0))::bigint
  from public.nexus_core_limits c left join public.nexus_core_daily d
    on d.day=(transaction_timestamp() at time zone 'UTC')::date
  where c.id=true and exists(select 1 from public.nexus_admin_model_access a where a.user_id=p_user)
  group by c.global_budget_microusd
$function$;
revoke all on function public.nexus_core_owner_chat_remaining(uuid) from public,anon,authenticated,service_role;
grant execute on function public.nexus_core_owner_chat_remaining(uuid) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_core_owner_chat_reserve(p_user uuid, p_request uuid, p_cost bigint)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare cfg public.nexus_core_limits%rowtype;
  d date := (transaction_timestamp() at time zone 'UTC')::date;
  all_req bigint; all_cost bigint;
begin
  if p_user is null or p_cost is null or p_cost<0 or p_cost>100000000
     or (p_cost>0 and p_request is null)
     or not exists(select 1 from public.nexus_admin_model_access where user_id=p_user) then return false; end if;
  select * into cfg from public.nexus_core_limits where id=true for update;
  if not found then return false; end if;
  select coalesce(sum(requests),0),coalesce(sum(reserved_microusd),0) into all_req,all_cost
    from public.nexus_core_daily where day=d;
  if all_req>=cfg.global_requests or all_cost+p_cost>cfg.global_budget_microusd then return false; end if;
  insert into public.nexus_core_daily(day,user_id,requests,images,reserved_microusd)
    values(d,p_user,1,0,p_cost)
    on conflict(day,user_id) do update set requests=public.nexus_core_daily.requests+1,
      reserved_microusd=public.nexus_core_daily.reserved_microusd+excluded.reserved_microusd;
  if p_cost>0 then
    insert into public.nexus_core_chat_holds(id,user_id,day,amount) values(p_request,p_user,d,p_cost);
  end if;
  return true;
end $function$;
revoke all on function public.nexus_core_owner_chat_reserve(uuid, uuid, bigint) from public,anon,authenticated,service_role;
grant execute on function public.nexus_core_owner_chat_reserve(uuid, uuid, bigint) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_credit_reserve(p_user uuid, p_request uuid, p_amount bigint)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare d date:=date_trunc('month',timezone('UTC',now()))::date; w public.nexus_credit_wallets%rowtype; inserted uuid;
begin
 if p_user is null or p_request is null or p_amount is null or p_amount<1 or p_amount>5000000 then return false; end if;
 select * into w from public.nexus_credit_wallets where user_id=p_user and period_start=d for update;
 if not found then return false; end if;
 if w.blocked or w.spent_microusd+w.reserved_microusd+p_amount>w.budget_microusd then return false; end if;
 insert into public.nexus_credit_reservations(request_id,user_id,period_start,amount_microusd)
 values(p_request,p_user,d,p_amount) on conflict(request_id) do nothing returning request_id into inserted;
 if inserted is null then return false; end if;
 update public.nexus_credit_wallets set reserved_microusd=reserved_microusd+p_amount where user_id=p_user and period_start=d;
 return true;
end; $function$;
revoke all on function public.nexus_credit_reserve(uuid, uuid, bigint) from public,anon,authenticated,service_role;
grant execute on function public.nexus_credit_reserve(uuid, uuid, bigint) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_credit_settle(p_user uuid, p_request uuid, p_actual bigint)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare r public.nexus_credit_reservations%rowtype;
begin
 if p_user is null or p_request is null or p_actual is null or p_actual<0 or p_actual>100000000 then return false; end if;
 select * into r from public.nexus_credit_reservations where user_id=p_user and request_id=p_request;
 if not found then return false; end if;
 perform 1 from public.nexus_credit_wallets where user_id=p_user and period_start=r.period_start for update;
 if not found then return false; end if;
 select * into r from public.nexus_credit_reservations where user_id=p_user and request_id=p_request for update;
 if r.actual_microusd is not null then return r.actual_microusd=p_actual; end if;
 update public.nexus_credit_wallets set reserved_microusd=reserved_microusd-r.amount_microusd,
 spent_microusd=spent_microusd+p_actual,
 blocked=blocked or p_actual>r.amount_microusd
 where user_id=p_user and period_start=r.period_start;
 update public.nexus_credit_reservations set actual_microusd=p_actual,settled_at=now() where request_id=p_request;
 return true;
end; $function$;
revoke all on function public.nexus_credit_settle(uuid, uuid, bigint) from public,anon,authenticated,service_role;
grant execute on function public.nexus_credit_settle(uuid, uuid, bigint) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_gem_passage_status_v4(p_user uuid, p_gem text, p_hashes text[])
 RETURNS TABLE(content_hash text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'extensions'
AS $function$
 select v.content_hash from public.nexus_gem_passage_vectors_v4 v
 join public.nexus_gem_docs d on d.id=v.doc_id and d.user_id=v.user_id and d.gem_id=v.gem_id
 where v.user_id=p_user and v.gem_id=p_gem and v.model_id='nvidia/nemotron-3.5-embed-1b:free'
 and cardinality(p_hashes) between 1 and 120 and v.content_hash=any(p_hashes);
$function$;
revoke all on function public.nexus_gem_passage_status_v4(uuid, text, text[]) from public,anon,authenticated,service_role;
grant execute on function public.nexus_gem_passage_status_v4(uuid, text, text[]) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_gift_pro_grant(p_owner uuid, p_user uuid, p_days integer, p_amount bigint)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if p_owner is null or p_user is null or p_owner=p_user or p_days is null or p_days not in (7,30) or p_amount is null or p_amount not in (500000,1000000,2000000) then return false; end if;
 perform 1 from public.nexus_core_limits where id=true for update;
 if not found then return false; end if;
 if exists(select 1 from public.nexus_gift_pro where user_id=p_user and revoked_at is null and expires_at>now()) then return false; end if;
 begin
  insert into public.nexus_gift_pro(user_id,granted_by,expires_at,allowance) values(p_user,p_owner,now()+make_interval(days=>p_days),p_amount);
 exception when foreign_key_violation then return false;
 end;
 return true;
end $function$;
revoke all on function public.nexus_gift_pro_grant(uuid, uuid, integer, bigint) from public,anon,authenticated,service_role;
grant execute on function public.nexus_gift_pro_grant(uuid, uuid, integer, bigint) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_gift_pro_reserve(p_user uuid, p_request uuid, p_amount bigint)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 cfg public.nexus_core_limits%rowtype;
 g public.nexus_gift_pro%rowtype;
 d date:=(transaction_timestamp() at time zone 'UTC')::date;
 own_req bigint; all_req bigint; own_cost bigint; all_cost bigint; committed bigint;
begin
 if p_user is null or p_request is null or p_amount is null or p_amount not between 1 and 500000 then return false; end if;
 select * into cfg from public.nexus_core_limits where id=true for update;
 if not found then return false; end if;
 select * into g from public.nexus_gift_pro where user_id=p_user and revoked_at is null and expires_at>now() order by created_at desc,id desc limit 1;
 if not found then return false; end if;
 select coalesce(sum(coalesce(actual,amount)),0) into committed from public.nexus_gift_pro_holds where gift_id=g.id;
 if committed+p_amount>g.allowance then return false; end if;
 select coalesce(sum(requests),0),coalesce(sum(requests) filter(where user_id=p_user),0),coalesce(sum(reserved_microusd),0),coalesce(sum(reserved_microusd) filter(where user_id=p_user),0)
 into all_req,own_req,all_cost,own_cost from public.nexus_core_daily where day=d;
 if own_req>=cfg.user_requests or all_req>=cfg.global_requests or own_cost+p_amount>cfg.user_budget_microusd or all_cost+p_amount>cfg.global_budget_microusd then return false; end if;
 insert into public.nexus_core_daily(day,user_id,requests,images,reserved_microusd) values(d,p_user,1,0,p_amount)
 on conflict(day,user_id) do update set requests=public.nexus_core_daily.requests+1,reserved_microusd=public.nexus_core_daily.reserved_microusd+excluded.reserved_microusd;
 insert into public.nexus_core_chat_holds(id,user_id,day,amount) values(p_request,p_user,d,p_amount);
 insert into public.nexus_gift_pro_holds(request_id,gift_id,amount) values(p_request,g.id,p_amount);
 return true;
end $function$;
revoke all on function public.nexus_gift_pro_reserve(uuid, uuid, bigint) from public,anon,authenticated,service_role;
grant execute on function public.nexus_gift_pro_reserve(uuid, uuid, bigint) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_gift_pro_revoke(p_owner uuid, p_user uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if p_owner is null or p_user is null or p_owner=p_user then return false; end if;
 perform 1 from public.nexus_core_limits where id=true for update;
 if not found then return false; end if;
 update public.nexus_gift_pro set revoked_at=now(),revoked_by=p_owner where user_id=p_user and revoked_at is null and expires_at>now();
 return found;
end $function$;
revoke all on function public.nexus_gift_pro_revoke(uuid, uuid) from public,anon,authenticated,service_role;
grant execute on function public.nexus_gift_pro_revoke(uuid, uuid) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_gift_pro_settle(p_request uuid, p_actual bigint)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare h public.nexus_gift_pro_holds%rowtype;
begin
 if p_actual is null or p_actual<0 or p_actual>1000000000000 then raise exception 'invalid cost'; end if;
 perform 1 from public.nexus_core_limits where id=true for update;
 select * into strict h from public.nexus_gift_pro_holds where request_id=p_request for update;
 if h.actual is not null then
  if h.actual<>p_actual then raise exception 'settlement conflict'; end if;
  return;
 end if;
 perform public.nexus_core_chat_settle(p_request,p_actual);
 update public.nexus_gift_pro_holds set actual=p_actual where request_id=p_request;
end $function$;
revoke all on function public.nexus_gift_pro_settle(uuid, bigint) from public,anon,authenticated,service_role;
grant execute on function public.nexus_gift_pro_settle(uuid, bigint) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_gift_pro_status(p_user uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select coalesce((select jsonb_build_object('active',true,'expiresAt',g.expires_at,'remaining',greatest(0,g.allowance-coalesce((select sum(coalesce(h.actual,h.amount)) from public.nexus_gift_pro_holds h where h.gift_id=g.id),0)))
 from public.nexus_gift_pro g where g.user_id=p_user and g.revoked_at is null and g.expires_at>now()
 order by g.created_at desc,g.id desc limit 1),'{"active":false,"remaining":0,"expiresAt":null}'::jsonb)
$function$;
revoke all on function public.nexus_gift_pro_status(uuid) from public,anon,authenticated,service_role;
grant execute on function public.nexus_gift_pro_status(uuid) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_image_storage_claim_delete(p_user uuid, p_asset uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if p_user is null or p_asset is null then return false; end if;
 perform 1 from public.nexus_image_storage_accounts where user_id=p_user for update;
 if not found then return false; end if;
 -- A deleting record is a resumable tombstone; the object is no longer served.
 -- The quota remains occupied until removal is independently confirmed.
 if not exists(
  select 1 from public.nexus_image_storage_inventory(p_user) i
  where i.asset_id=p_asset and i.inventory_complete and i.reference_count=0
    and i.asset_state in ('stored','orphaned','deleting')
 ) then return false; end if;
 update public.nexus_image_storage_assets set state='deleting'
 where id=p_asset and user_id=p_user and state in ('stored','orphaned','deleting');
 return found;
end $function$;
revoke all on function public.nexus_image_storage_claim_delete(uuid, uuid) from public,anon,authenticated,service_role;
grant execute on function public.nexus_image_storage_claim_delete(uuid, uuid) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_image_storage_commit(p_user uuid, p_asset uuid, p_bytes bigint)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if p_bytes is null or p_bytes<1 or p_bytes>7340032 then return false; end if;
 perform 1 from public.nexus_image_storage_accounts where user_id=p_user for update;
 if not found then return false; end if;
 update public.nexus_image_storage_assets set state='stored',bytes=p_bytes,stored_at=now()
 where id=p_asset and user_id=p_user and state='reserved' and bytes>=p_bytes;
 return found;
end $function$;
revoke all on function public.nexus_image_storage_commit(uuid, uuid, bigint) from public,anon,authenticated,service_role;
grant execute on function public.nexus_image_storage_commit(uuid, uuid, bigint) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_image_storage_finish_delete(p_user uuid, p_asset uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if p_user is null or p_asset is null then return false; end if;
 perform 1 from public.nexus_image_storage_accounts where user_id=p_user for update;
 if not found then return false; end if;
 delete from public.nexus_image_storage_assets
 where id=p_asset and user_id=p_user and state='deleting';
 return found;
end $function$;
revoke all on function public.nexus_image_storage_finish_delete(uuid, uuid) from public,anon,authenticated,service_role;
grant execute on function public.nexus_image_storage_finish_delete(uuid, uuid) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_image_storage_inventory(p_user uuid)
 RETURNS TABLE(asset_id uuid, asset_state text, asset_bytes bigint, created_at timestamp with time zone, reference_count bigint, inventory_complete boolean)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 with chats as materialized (
  select c.messages from public.nexus_chats c where c.user_id=p_user limit 5001
 ), quality as (
  select count(*)<=5000 and coalesce(bool_and(jsonb_typeof(messages)='array'),true) and count(*)=count(messages) as complete
  from chats
 ), refs as (
  select lower(m.value->>'imageAssetId') as asset, count(*) as n
  from chats c cross join lateral jsonb_array_elements(
   case when jsonb_typeof(c.messages)='array' then c.messages else '[]'::jsonb end
  ) m(value)
  where jsonb_typeof(m.value->'imageAssetId')='string'
  group by lower(m.value->>'imageAssetId')
 )
 select a.id,a.state,a.bytes,a.created_at,
  case when q.complete then coalesce(r.n,0) else null end,
  q.complete
 from public.nexus_image_storage_assets a cross join quality q
 left join refs r on r.asset=a.id::text
 where a.user_id=p_user
 order by a.created_at,a.id
 limit 50
$function$;
revoke all on function public.nexus_image_storage_inventory(uuid) from public,anon,authenticated,service_role;
grant execute on function public.nexus_image_storage_inventory(uuid) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_image_storage_release_unused(p_user uuid, p_asset uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 perform 1 from public.nexus_image_storage_accounts where user_id=p_user for update;
 if not found then return false; end if;
 delete from public.nexus_image_storage_assets where id=p_asset and user_id=p_user and state='reserved';
 return found;
end $function$;
revoke all on function public.nexus_image_storage_release_unused(uuid, uuid) from public,anon,authenticated,service_role;
grant execute on function public.nexus_image_storage_release_unused(uuid, uuid) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_image_storage_reserve(p_user uuid, p_asset uuid, p_bytes bigint)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare total_bytes bigint; total_objects bigint;
begin
 if p_user is null or p_asset is null or p_bytes is null or p_bytes<1 or p_bytes>7340032 then return false; end if;
 insert into public.nexus_image_storage_accounts(user_id) values(p_user) on conflict do nothing;
 perform 1 from public.nexus_image_storage_accounts where user_id=p_user for update;
 if exists(select 1 from public.nexus_image_storage_assets where id=p_asset) then return false; end if;
 select coalesce(sum(bytes),0),count(*) into total_bytes,total_objects
 from public.nexus_image_storage_assets where user_id=p_user;
 if total_bytes+p_bytes>104857600 or total_objects>=50 then return false; end if;
 insert into public.nexus_image_storage_assets(id,user_id,state,bytes) values(p_asset,p_user,'reserved',p_bytes)
 on conflict do nothing;
 return found;
end $function$;
revoke all on function public.nexus_image_storage_reserve(uuid, uuid, bigint) from public,anon,authenticated,service_role;
grant execute on function public.nexus_image_storage_reserve(uuid, uuid, bigint) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_knowledge_active(p_user uuid, p_gem text, p_doc text, p_hash text, p_token uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select exists(select 1 from public.nexus_knowledge_jobs j
 join public.nexus_gem_docs d on d.id=j.doc_id and d.user_id=j.user_id and d.gem_id=j.gem_id
 join public.nexus_user_settings s on s.user_id=j.user_id
 where j.user_id=p_user and j.gem_id=p_gem and j.doc_id=p_doc and j.state='claimed'
 and j.source_hash=p_hash and j.claim_token=p_token and d.knowledge_source_hash=p_hash and s.knowledge_semantic_allowed);
$function$;
revoke all on function public.nexus_knowledge_active(uuid, text, text, text, uuid) from public,anon,authenticated,service_role;
grant execute on function public.nexus_knowledge_active(uuid, text, text, text, uuid) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_knowledge_claim(p_user uuid, p_gem text, p_token uuid)
 RETURNS TABLE(doc_id text, source_hash text)
 LANGUAGE sql
 SET search_path TO ''
AS $function$
 with next_job as (
  select j.doc_id from public.nexus_knowledge_jobs j
  join public.nexus_gem_docs d on d.id=j.doc_id and d.user_id=j.user_id and d.gem_id=j.gem_id
  where j.user_id=p_user and j.gem_id=p_gem and j.state='pending' and p_token is not null
  order by j.created_at,j.doc_id limit 1 for update of j skip locked
 )
 update public.nexus_knowledge_jobs j set state='claimed',claim_token=p_token,updated_at=now()
 from next_job n where j.doc_id=n.doc_id returning j.doc_id,j.source_hash;
$function$;
revoke all on function public.nexus_knowledge_claim(uuid, text, uuid) from public,anon,authenticated,service_role;
grant execute on function public.nexus_knowledge_claim(uuid, text, uuid) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_knowledge_enqueue(p_user uuid, p_gem text, p_doc text, p_hash text)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if p_user is null or p_gem is null or char_length(p_gem) not between 1 and 100
 or p_doc is null or char_length(p_doc) not between 1 and 200 or p_hash is null or p_hash !~ '^[a-f0-9]{64}$' then return false; end if;
 insert into public.nexus_knowledge_jobs(doc_id,user_id,gem_id,source_hash)
 select d.id,d.user_id,d.gem_id,p_hash from public.nexus_gem_docs d
 where d.id=p_doc and d.user_id=p_user and d.gem_id=p_gem
 on conflict(doc_id) do nothing;
 return exists(select 1 from public.nexus_knowledge_jobs j
 join public.nexus_gem_docs d on d.id=j.doc_id and d.user_id=j.user_id and d.gem_id=j.gem_id
 where j.doc_id=p_doc and j.user_id=p_user and j.gem_id=p_gem and j.source_hash=p_hash);
end $function$;
revoke all on function public.nexus_knowledge_enqueue(uuid, text, text, text) from public,anon,authenticated,service_role;
grant execute on function public.nexus_knowledge_enqueue(uuid, text, text, text) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_knowledge_finish(p_user uuid, p_gem text, p_doc text, p_hash text, p_token uuid, p_completed boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare current_ok boolean:=false;
begin
 if p_token is null or p_completed is null then return false; end if;
 if p_completed then
  select true into current_ok from public.nexus_gem_docs d join public.nexus_user_settings s on s.user_id=d.user_id
  where d.id=p_doc and d.user_id=p_user and d.gem_id=p_gem and d.knowledge_source_hash=p_hash and s.knowledge_semantic_allowed
  for share of d,s;
 end if;
 update public.nexus_knowledge_jobs j set state=case when p_completed and coalesce(current_ok,false) then 'completed' else 'blocked' end,claim_token=null,updated_at=now()
 where j.user_id=p_user and j.gem_id=p_gem and j.doc_id=p_doc and j.source_hash=p_hash and j.state='claimed' and j.claim_token=p_token;
 return found and (not p_completed or coalesce(current_ok,false));
end $function$;
revoke all on function public.nexus_knowledge_finish(uuid, text, text, text, uuid, boolean) from public,anon,authenticated,service_role;
grant execute on function public.nexus_knowledge_finish(uuid, text, text, text, uuid, boolean) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_knowledge_prepare_scope(p_user uuid, p_gem text)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare n integer;
begin
 if p_user is null or p_gem is null or char_length(p_gem) not between 1 and 100 then return 0; end if;
 if not exists(select 1 from public.nexus_user_settings s where s.user_id=p_user and s.knowledge_semantic_allowed for share) then return 0; end if;
 -- A pending or terminal job can be refreshed only for a different source
 -- version; never retry same-version blocked or an in-flight claim.
 insert into public.nexus_knowledge_jobs as j(doc_id,user_id,gem_id,source_hash)
 select d.id,d.user_id,d.gem_id,d.knowledge_source_hash
 from public.nexus_gem_docs d
 left join public.nexus_knowledge_jobs old on old.doc_id=d.id
 where d.user_id=p_user and d.gem_id=p_gem
 and (old.doc_id is null or (old.source_hash<>d.knowledge_source_hash and old.state<>'claimed' and old.user_id=d.user_id and old.gem_id=d.gem_id))
 order by d.id limit 120
 on conflict(doc_id) do update set source_hash=excluded.source_hash,state='pending',claim_token=null,updated_at=now()
 where j.user_id=excluded.user_id and j.gem_id=excluded.gem_id and j.source_hash<>excluded.source_hash and j.state<>'claimed';
 get diagnostics n=row_count;
 return n;
end $function$;
revoke all on function public.nexus_knowledge_prepare_scope(uuid, text) from public,anon,authenticated,service_role;
grant execute on function public.nexus_knowledge_prepare_scope(uuid, text) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_knowledge_write_batch(p_user uuid, p_gem text, p_doc text, p_hash text, p_token uuid, p_rows jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare n integer;
begin
 if jsonb_typeof(p_rows) is distinct from 'array' then return false; end if;
 if jsonb_array_length(p_rows) not between 1 and 8 or octet_length(p_rows::text)>250000 then return false; end if;
 if exists(select 1 from jsonb_array_elements(p_rows) x
 where jsonb_typeof(x) is distinct from 'object' or jsonb_typeof(x->'passage_index') is distinct from 'number'
 or (x->>'passage_index') !~ '^(0|[1-9][0-9]?|1[01][0-9])$'
 or jsonb_typeof(x->'content_hash') is distinct from 'string' or (x->>'content_hash') !~ '^[a-f0-9]{64}$'
 or jsonb_typeof(x->'embedding') is distinct from 'string') then return false; end if;
 if (select count(distinct x->>'passage_index') from jsonb_array_elements(p_rows) x)<>jsonb_array_length(p_rows) then return false; end if;
 if not exists(select 1 from public.nexus_knowledge_jobs j
 join public.nexus_gem_docs d on d.id=j.doc_id and d.user_id=j.user_id and d.gem_id=j.gem_id
 join public.nexus_user_settings s on s.user_id=j.user_id
 where j.user_id=p_user and j.gem_id=p_gem and j.doc_id=p_doc and j.state='claimed' and j.source_hash=p_hash
 and j.claim_token=p_token and d.knowledge_source_hash=p_hash and s.knowledge_semantic_allowed
 for update of j for share of d,s) then return false; end if;
 insert into public.nexus_gem_passage_vectors_v4 as v(doc_id,user_id,gem_id,passage_index,content_hash,model_id,embedding,updated_at)
 select p_doc,p_user,p_gem,r.passage_index,r.content_hash,'nvidia/nemotron-3.5-embed-1b:free',r.embedding,now()
 from jsonb_populate_recordset(null::public.nexus_gem_passage_vectors_v4,p_rows) r
 on conflict(doc_id,passage_index,model_id) do update set content_hash=excluded.content_hash,embedding=excluded.embedding,updated_at=now()
 where v.user_id=excluded.user_id and v.gem_id=excluded.gem_id;
 get diagnostics n=row_count;
 if n<>jsonb_array_length(p_rows) then raise exception 'knowledge batch conflict'; end if;
 return true;
end $function$;
revoke all on function public.nexus_knowledge_write_batch(uuid, text, text, text, uuid, jsonb) from public,anon,authenticated,service_role;
grant execute on function public.nexus_knowledge_write_batch(uuid, text, text, text, uuid, jsonb) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_match_gem_passages_v4(p_user uuid, p_gem text, p_hashes text[], p_query extensions.vector, p_limit integer DEFAULT 12)
 RETURNS TABLE(doc_id text, content_hash text, similarity double precision)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'extensions'
AS $function$
 select v.doc_id,v.content_hash,1-(v.embedding <=> p_query)
 from public.nexus_gem_passage_vectors_v4 v
 join public.nexus_gem_docs d on d.id=v.doc_id and d.user_id=v.user_id and d.gem_id=v.gem_id
 where v.user_id=p_user and v.gem_id=p_gem and v.model_id='nvidia/nemotron-3.5-embed-1b:free'
 and cardinality(p_hashes) between 1 and 120 and v.content_hash=any(p_hashes)
 order by v.embedding <=> p_query, v.doc_id, v.passage_index
 limit least(12,greatest(1,coalesce(p_limit,12)));
$function$;
revoke all on function public.nexus_match_gem_passages_v4(uuid, text, text[], extensions.vector, integer) from public,anon,authenticated,service_role;
grant execute on function public.nexus_match_gem_passages_v4(uuid, text, text[], extensions.vector, integer) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_match_gem_vectors_v3(p_user uuid, p_gem text, p_query extensions.vector, p_limit integer DEFAULT 8)
 RETURNS TABLE(doc_id text, content_hash text, similarity double precision)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'extensions'
AS $function$
 select v.doc_id,v.content_hash,1-(v.embedding <=> p_query) from public.nexus_gem_vectors_v3 v
 join public.nexus_gem_docs d on d.id=v.doc_id and d.user_id=v.user_id and d.gem_id=v.gem_id
 where v.user_id=p_user and v.gem_id=p_gem and v.model_id='nvidia/nemotron-3.5-embed-1b:free'
 order by v.embedding <=> p_query limit least(12,greatest(1,coalesce(p_limit,8)));
$function$;
revoke all on function public.nexus_match_gem_vectors_v3(uuid, text, extensions.vector, integer) from public,anon,authenticated,service_role;
grant execute on function public.nexus_match_gem_vectors_v3(uuid, text, extensions.vector, integer) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_memory_snapshot_write(p_user uuid, p_expected bigint, p_records jsonb)
 RETURNS bigint
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare next_revision bigint;
begin
 if p_user is null or p_expected is null or p_expected not between 0 and 9007199254740990
 or p_records is null or jsonb_typeof(p_records)<>'array' or octet_length(p_records::text)>131072 then return null; end if;
 if jsonb_array_length(p_records)>100 then return null; end if;
 if exists(
  select 1 from jsonb_array_elements(p_records) as r(v)
  where jsonb_typeof(v)<>'object'
   or jsonb_typeof(v->'id') is distinct from 'string'
   or coalesce(v->>'id','') !~ '^[A-Za-z0-9_-]{1,128}$'
   or jsonb_typeof(v->'text') is distinct from 'string'
   or coalesce(char_length(btrim(v->>'text')),0) not between 1 and 240
   or char_length(v->>'text')>240
   or jsonb_typeof(v->'category') is distinct from 'string'
   or coalesce(v->>'category','') not in ('Profil','Tercih','Hedef','Proje','Diğer')
   or jsonb_typeof(v->'approved') is distinct from 'boolean'
   or jsonb_typeof(v->'createdAt') is distinct from 'number'
   or coalesce(v->>'createdAt','') !~ '^[0-9]{1,13}$'
 ) then return null; end if;
 if exists(select 1 from jsonb_array_elements(p_records) as r(v)
  where (v - array['id','text','category','approved','createdAt']::text[]) <> '{}'::jsonb) then return null; end if;
 if exists(select 1 from jsonb_array_elements(p_records) as r(v) group by v->>'id' having count(*)>1) then return null; end if;
 if p_expected=0 then
  insert into public.nexus_memory_snapshots(user_id,revision,records)
  values(p_user,1,p_records) on conflict(user_id) do nothing
  returning revision into next_revision;
 else
  update public.nexus_memory_snapshots set revision=revision+1,records=p_records,updated_at=now()
  where user_id=p_user and revision=p_expected returning revision into next_revision;
 end if;
 return next_revision;
end $function$;
revoke all on function public.nexus_memory_snapshot_write(uuid, bigint, jsonb) from public,anon,authenticated,service_role;
grant execute on function public.nexus_memory_snapshot_write(uuid, bigint, jsonb) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_record_model_health(p_model text, p_success boolean, p_latency integer)
 RETURNS void
 LANGUAGE sql
 SET search_path TO ''
AS $function$
 insert into public.nexus_model_health as h(model_id,samples,successes,latency_ms,failure_rate,updated_at)
 select p_model,1,case when p_success then 1 else 0 end,least(p_latency,120000),case when p_success then 0 else 1 end,now()
 where p_model ~ '^[a-zA-Z0-9._-]+/[a-zA-Z0-9._:-]+$' and length(p_model)<=180 and p_latency>=0 and p_success is not null
 on conflict(model_id) do update set
 samples=h.samples+1,successes=h.successes+excluded.successes,
 latency_ms=case when h.updated_at<now()-interval '1 day' then excluded.latency_ms else h.latency_ms*0.85+excluded.latency_ms*0.15 end,
 failure_rate=case when h.updated_at<now()-interval '1 day' then excluded.failure_rate else h.failure_rate*0.85+excluded.failure_rate*0.15 end,
 updated_at=now();
$function$;
revoke all on function public.nexus_record_model_health(text, boolean, integer) from public,anon,authenticated,service_role;
grant execute on function public.nexus_record_model_health(text, boolean, integer) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_reserve_request(p_user uuid, p_feature text, p_cost bigint)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  cfg public.nexus_core_limits%rowtype;
  d date := (transaction_timestamp() at time zone 'UTC')::date;
  own_req bigint; own_img bigint; own_cost bigint;
  all_req bigint; all_img bigint; all_cost bigint;
  img integer;
begin
  if p_user is null or p_feature not in ('chat','image') or p_cost is null or p_cost < 0 or p_cost > 100000000 then
    return false;
  end if;

  img := case when p_feature = 'image' then 1 else 0 end;
  select * into cfg from public.nexus_core_limits where id = true for update;
  if not found then return false; end if;

  if p_cost > 0 and not cfg.paid_enabled and (
    p_feature is distinct from 'chat' or not exists (
      select 1 from public.nexus_admin_model_access where user_id = p_user
    )
  ) then return false; end if;

  select coalesce(sum(requests),0), coalesce(sum(images),0), coalesce(sum(reserved_microusd),0),
         coalesce(sum(requests) filter(where user_id = p_user),0),
         coalesce(sum(images) filter(where user_id = p_user),0),
         coalesce(sum(reserved_microusd) filter(where user_id = p_user),0)
  into all_req, all_img, all_cost, own_req, own_img, own_cost
  from public.nexus_core_daily where day = d;

  if own_req >= cfg.user_requests or all_req >= cfg.global_requests
     or own_img + img > cfg.user_images or all_img + img > cfg.global_images
     or own_cost + p_cost > cfg.user_budget_microusd or all_cost + p_cost > cfg.global_budget_microusd then
    return false;
  end if;

  insert into public.nexus_core_daily(day,user_id,requests,images,reserved_microusd)
  values(d,p_user,1,img,p_cost)
  on conflict(day,user_id) do update
  set requests = public.nexus_core_daily.requests + 1,
      images = public.nexus_core_daily.images + excluded.images,
      reserved_microusd = public.nexus_core_daily.reserved_microusd + excluded.reserved_microusd;
  return true;
end;
$function$;
revoke all on function public.nexus_reserve_request(uuid, text, bigint) from public,anon,authenticated,service_role;
grant execute on function public.nexus_reserve_request(uuid, text, bigint) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_support_create(p_user uuid, p_request uuid, p_category text, p_subject text, p_body text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare ticket uuid;
begin
 if p_user is null or p_request is null or p_category is null or p_category not in ('account','billing','model','bug','privacy','other') or p_subject is null or char_length(btrim(p_subject)) not between 3 and 100 or p_body is null or char_length(btrim(p_body)) not between 10 and 2000 then return null; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('nexus-support:'||p_user::text,0));
 select id into ticket from public.nexus_support_tickets where user_id=p_user and request_id=p_request;
 if found then return ticket; end if;
 if (select count(*) from public.nexus_support_tickets where user_id=p_user and created_at>now()-interval '24 hours')>=3 or (select count(*) from public.nexus_support_tickets where user_id=p_user and status<>'resolved')>=5 then return null; end if;
 insert into public.nexus_support_tickets(user_id,request_id,category,subject,body)
 values(p_user,p_request,p_category,btrim(p_subject),btrim(p_body)) returning id into ticket;
 return ticket;
end $function$;
revoke all on function public.nexus_support_create(uuid, uuid, text, text, text) from public,anon,authenticated,service_role;
grant execute on function public.nexus_support_create(uuid, uuid, text, text, text) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_support_update(p_id uuid, p_status text, p_response text)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if p_id is null or p_status is null then return false; end if;
 if p_status='in_progress' and p_response is null then
  update public.nexus_support_tickets set status='in_progress',updated_at=now() where id=p_id and status='open';
 elsif p_status='resolved' and p_response is not null and char_length(btrim(p_response)) between 3 and 2000 then
  update public.nexus_support_tickets set status='resolved',response=btrim(p_response),updated_at=now() where id=p_id and status in ('open','in_progress');
 else return false; end if;
 return found;
end $function$;
revoke all on function public.nexus_support_update(uuid, text, text) from public,anon,authenticated,service_role;
grant execute on function public.nexus_support_update(uuid, text, text) to service_role;
CREATE OR REPLACE FUNCTION public.nexus_touch_presence()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
 insert into public.nexus_presence(user_id) values(auth.uid()) on conflict(user_id) do update set seen_at=now() where public.nexus_presence.seen_at < now()-interval '20 seconds';
$function$;
revoke all on function public.nexus_touch_presence() from public,anon,authenticated,service_role;
grant execute on function public.nexus_touch_presence() to authenticated;