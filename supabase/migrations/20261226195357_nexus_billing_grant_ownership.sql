-- Preserve existing billing RPC signatures and service-only access.
set local lock_timeout = '3s';

create unique index if not exists nexus_billing_subscription_owner
 on public.nexus_billing_subscriptions(id,user_id);
create index if not exists nexus_billing_grants_subscription_owner
 on public.nexus_billing_grants(subscription,user_id);
create index if not exists nexus_billing_holds_user_created
 on public.nexus_billing_holds(user_id,created_at);
create index if not exists nexus_billing_parts_source on public.nexus_billing_parts(source);
create index if not exists nexus_credit_reservations_wallet
 on public.nexus_credit_reservations(user_id,period_start);

-- Top-ups have a null subscription and keep their existing user FK.
alter table public.nexus_billing_grants add constraint nexus_billing_grant_owner_fk
 foreign key(subscription,user_id) references public.nexus_billing_subscriptions(id,user_id);

create or replace function public.nexus_billing_grant(
 p_source text,p_user uuid,p_sub text,p_start timestamptz,p_amount bigint,p_refund boolean)
returns void language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
 insert into public.nexus_billing_grants as g(source,user_id,subscription,starts_at,ends_at,amount,refunded)
 values(p_source,p_user,p_sub,p_start,case when p_sub is not null then p_start+interval '1 month' end,p_amount,p_refund)
 on conflict(source) do update set refunded=g.refunded or excluded.refunded,
 amount=least(g.amount,excluded.amount)
 where g.user_id=excluded.user_id and g.subscription is not distinct from excluded.subscription;
 if not found then
  raise exception 'Billing source binding mismatch' using errcode='23514';
 end if;
end $$;
revoke all on function public.nexus_billing_grant(text,uuid,text,timestamptz,bigint,boolean) from public,anon,authenticated;
grant execute on function public.nexus_billing_grant(text,uuid,text,timestamptz,bigint,boolean) to service_role;
