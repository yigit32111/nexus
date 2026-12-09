-- Run after tests/credit-fixture.sql and supabase/setup/model-benchmark-budget-v1.sql.
-- Isolated test accounts only.
begin;
do $$
declare
 a uuid:='00000000-0000-4000-8000-000000000001';
 b uuid:='00000000-0000-4000-8000-000000000002';
 c uuid:='00000000-0000-4000-8000-000000000003';
 r1 uuid:='10000000-0000-4000-8000-000000000001';
 r2 uuid:='10000000-0000-4000-8000-000000000002';
 r3 uuid:='10000000-0000-4000-8000-000000000003';
begin
 if has_function_privilege('anon','public.nexus_benchmark_open_v1(uuid)','EXECUTE') or has_function_privilege('authenticated','public.nexus_benchmark_reserve_v1(uuid,uuid,text,bigint)','EXECUTE') or has_function_privilege('authenticated','public.nexus_benchmark_settle_v1(uuid,uuid,bigint)','EXECUTE') then raise exception 'client execution allowed'; end if;
 if has_table_privilege('anon','public.nexus_benchmark_hold_v1','SELECT') or has_table_privilege('authenticated','public.nexus_benchmark_grant_v1','UPDATE') then raise exception 'client table access allowed'; end if;
 if not has_function_privilege('service_role','public.nexus_benchmark_reserve_v1(uuid,uuid,text,bigint)','EXECUTE') then raise exception 'server cannot reserve'; end if;
 if public.nexus_benchmark_reserve_v1(a,r1,'chat-1',1) then raise exception 'ungranted'; end if;
 if not public.nexus_benchmark_open_v1(a) or public.nexus_benchmark_open_v1(a) then raise exception 'grant not single use'; end if;
 if public.nexus_benchmark_reserve_v1(a,r1,'unknown',1) or public.nexus_benchmark_reserve_v1(a,r1,'chat-1',300001) or public.nexus_benchmark_reserve_v1(a,r1,'chat-1',0) then raise exception 'invalid reservation'; end if;
 if not public.nexus_benchmark_reserve_v1(a,r1,'chat-1',200000) then raise exception 'reserve failed'; end if;
 if public.nexus_benchmark_reserve_v1(a,r2,'math-1',1) then raise exception 'unresolved reservation allowed'; end if;
 if public.nexus_benchmark_settle_v1(b,r1,0) or public.nexus_benchmark_settle_v1(a,r1,null) then raise exception 'invalid settlement'; end if;
 if not public.nexus_benchmark_settle_v1(a,r1,150000) or not public.nexus_benchmark_settle_v1(a,r1,150000) or public.nexus_benchmark_settle_v1(a,r1,1) then raise exception 'settlement not idempotent'; end if;
 if public.nexus_benchmark_reserve_v1(a,r2,'chat-1',1) or public.nexus_benchmark_reserve_v1(a,r2,'math-1',150001) then raise exception 'duplicate case or cap bypass'; end if;
 if not public.nexus_benchmark_reserve_v1(a,r2,'math-1',150000) then raise exception 'exact remaining cap denied'; end if;
 if not public.nexus_benchmark_revoke_v1(a) or public.nexus_benchmark_open_v1(a) then raise exception 'revocation or refill failure'; end if;
 if not public.nexus_benchmark_settle_v1(a,r2,100000) or public.nexus_benchmark_reserve_v1(a,r3,'logic-1',1) then raise exception 'revoked grant cannot reserve, but must settle'; end if;
 if not public.nexus_benchmark_open_v1(b) or not public.nexus_benchmark_reserve_v1(b,r3,'chat-1',100) or not public.nexus_benchmark_settle_v1(b,r3,101) then raise exception 'overrun accounting'; end if;
 if public.nexus_benchmark_reserve_v1(b,gen_random_uuid(),'chat-2',1) then raise exception 'overrun not blocked'; end if;
 if not public.nexus_benchmark_open_v1(c) then raise exception 'third grant failed'; end if;
 update public.nexus_benchmark_grant_v1 set created_at=now()-interval '16 minutes',expires_at=now()-interval '1 minute' where owner_id=c;
 if public.nexus_benchmark_reserve_v1(c,gen_random_uuid(),'chat-1',1) or public.nexus_benchmark_open_v1(c) then raise exception 'expired grant allowed'; end if;
end $$;
rollback;
-- A real service role can execute with no definer escalation.
begin;
set local role service_role;
select public.nexus_benchmark_open_v1('00000000-0000-4000-8000-000000000001');
select public.nexus_benchmark_reserve_v1('00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','chat-1',12500);
select public.nexus_benchmark_settle_v1('00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',100);
rollback;
