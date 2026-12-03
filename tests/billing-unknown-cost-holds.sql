-- Disposable fixture, never run against customer accounts.
begin;
insert into auth.users(id) values ('50000000-0000-4000-8000-000000000001');
set local role service_role;
do $$
declare
 u uuid:='50000000-0000-4000-8000-000000000001';
 a uuid:='50000000-0000-4000-8000-000000000002';
 b uuid:='50000000-0000-4000-8000-000000000003';
begin
 if has_function_privilege('authenticated','public.nexus_billing_reserve(uuid,uuid,text,bigint,boolean)','EXECUTE') then raise exception 'reservation exposed'; end if;
 perform public.nexus_billing_subscription('alpha3-fixture',u,'pro','active',now(),now()+interval '1 month');
 perform public.nexus_billing_grant('alpha3-fixture-credit',u,'alpha3-fixture',now(),1000,false);
 if not public.nexus_billing_reserve_tracked(u,a,'fixture/model',700,false) then raise exception 'initial reserve failed'; end if;
 update public.nexus_billing_holds set created_at=now()-interval '25 hours' where id=a;
 if public.nexus_billing_reserve_tracked(u,b,'fixture/model',400,false) then raise exception 'unknown cost released or overspend admitted'; end if;
 if not exists(select 1 from public.nexus_billing_holds where id=a and actual is null) or not exists(select 1 from public.nexus_core_chat_holds where id=a and actual is null) then raise exception 'unknown hold settled'; end if;
 if not exists(select 1 from public.nexus_billing_grants where source='alpha3-fixture-credit' and held=700 and spent=0) then raise exception 'hold changed'; end if;
 perform public.nexus_billing_settle_tracked(a,200);
 perform public.nexus_billing_settle_tracked(a,200);
 if not exists(select 1 from public.nexus_billing_grants where source='alpha3-fixture-credit' and held=0 and spent=200) or not exists(select 1 from public.nexus_core_chat_holds where id=a and actual=200) then raise exception 'verified settlement not idempotent'; end if;
 if not public.nexus_billing_reserve_tracked(u,b,'fixture/model',400,false) then raise exception 'confirmed settlement did not free remaining credit'; end if;
end $$;
rollback;
