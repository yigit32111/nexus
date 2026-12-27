set local lock_timeout='3s';
-- Report the effective allowance after refunds, including spent and held amounts.
create or replace function public.nexus_billing_balance(p_user uuid) returns jsonb language sql stable set search_path=public as $$
 with valid as (
 select g.* from nexus_billing_grants g left join nexus_billing_subscriptions s on s.id=g.subscription
 where g.user_id=p_user and not g.refunded and g.starts_at<=now() and (g.ends_at is null or g.ends_at>now()) and
 (g.subscription is null or (s.status in ('active','cancelled') and (s.ends_at is null or s.ends_at>now()))))
 select jsonb_build_object('pro',count(*) filter(where subscription is not null)>0,
 'monthlyAllowance',coalesce(sum(amount) filter(where subscription is not null),0),
 'monthly',coalesce(sum(greatest(0,amount-held-spent)) filter(where subscription is not null),0),
 'extra',coalesce(sum(greatest(0,amount-held-spent)) filter(where subscription is null),0),
 'pending',(select coalesce(sum(amount),0) from nexus_billing_holds where user_id=p_user and actual is null)) from valid
$$;

revoke all on function public.nexus_billing_balance(uuid) from public,anon,authenticated;
grant execute on function public.nexus_billing_balance(uuid) to service_role;

-- Do not infer zero cost from a timeout or elapsed time. Existing balances are not rewritten.

create or replace function public.nexus_billing_reserve(p_user uuid,p_request uuid,p_model text,p_amount bigint,p_extra boolean)
returns boolean language plpgsql set search_path=public as $$
declare b jsonb; grant_row record; remaining bigint:=p_amount; portion bigint;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
 -- Unknown provider costs remain held until a verified settlement.
 b:=nexus_billing_balance(p_user);
 if p_amount is null or p_amount not between 1 and 5000000 or (not (b->>'pro')::boolean and p_extra is not true)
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
end $$;
revoke all on function public.nexus_billing_reserve(uuid,uuid,text,bigint,boolean) from public,anon,authenticated;
grant execute on function public.nexus_billing_reserve(uuid,uuid,text,bigint,boolean) to service_role;

