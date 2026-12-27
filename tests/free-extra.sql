-- Run against a clean test fixture after installing free-extra-v1.sql.
begin;
do $$
declare
 u uuid := '00000000-0000-4000-8000-000000000001'; r uuid:=gen_random_uuid();
begin
 perform public.nexus_billing_mode('test');
 perform public.nexus_billing_grant('paddle/fixture',u,null,now(),1500000,false);
 perform public.nexus_billing_grant('paddle/fixture',u,null,now(),1500000,false);
 if (public.nexus_billing_balance(u)->>'pro')::boolean then raise exception 'unexpected upgrade'; end if;
 if public.nexus_billing_reserve(u,r,'model',900,false) then raise exception 'missing consent'; end if;
 if public.nexus_billing_reserve(u,r,'model',1500001,true) then raise exception 'overdraft'; end if;
 if not public.nexus_billing_reserve(u,r,'model',900,true) then raise exception 'reservation failed'; end if;
 perform public.nexus_billing_settle(r,820);
 if (public.nexus_billing_balance(u)->>'extra')::int<>1499180 then raise exception 'settlement mismatch'; end if;
 perform public.nexus_billing_grant('paddle/fixture',u,null,now(),0,true);
 perform public.nexus_billing_grant('paddle/fixture',u,null,now(),1500000,false);
 if public.nexus_billing_reserve(u,gen_random_uuid(),'model',1,true) then raise exception 'refund replay'; end if;
 perform public.nexus_billing_grant('paddle/last',u,null,now(),100,false);
 r:=gen_random_uuid();
 if not public.nexus_billing_reserve(u,r,'model',100,true) then raise exception 'last credit blocked'; end if;
 perform public.nexus_billing_settle(r,100);
 if public.nexus_billing_reserve(u,gen_random_uuid(),'model',1,true) then raise exception 'empty wallet accepted'; end if;
 perform public.nexus_billing_subscription('sample-plan',u,'pro','active',now(),now()+interval '1 month');
 perform public.nexus_billing_grant('sample-invoice',u,'sample-plan',now(),2000000,false);
 r:=gen_random_uuid();
 if not public.nexus_billing_reserve(u,r,'model',100,false) then raise exception 'monthly reserve failed'; end if;
 if (public.nexus_billing_balance(u)->>'monthlyAllowance')::int is distinct from 2000000
 or (public.nexus_billing_balance(u)->>'monthly')::int is distinct from 1999900 then raise exception 'monthly balance mismatch'; end if;
end $$;
rollback;
