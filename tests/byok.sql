\set ON_ERROR_STOP on
do $$begin
 if has_table_privilege('authenticated','public.nexus_provider_credentials','SELECT')
 or has_table_privilege('anon','public.nexus_provider_credentials','SELECT')
 or has_function_privilege('authenticated','public.nexus_byok_reserve(uuid,uuid,uuid,uuid,text,bigint)','execute')
 then raise exception 'browser has vault access';end if;
end$$;
set role service_role;
do $$
declare u uuid:='00000000-0000-4000-8000-000000000001'; other uuid:=gen_random_uuid();
 c uuid:=gen_random_uuid(); r uuid; req uuid:=gen_random_uuid();
begin
 if not public.nexus_byok_connect(u,c,'openai','fixture','demo','{"version":"v1","nonce":"x","tag":"x","ciphertext":"x"}','[{"id":"gpt-test"}]',12) then raise exception 'creation';end if;
 select revision into r from public.nexus_provider_connections where id=c;
 if public.nexus_byok_reserve(other,c,r,req,'gpt-test',1)<>'CONNECTION_DISABLED' then raise exception 'scope';end if;
 update public.nexus_provider_connections set budget='{"daily":100,"monthly":110,"perRequest":60,"threshold":75,"paused":false}' where id=c;
 if public.nexus_byok_reserve(u,c,r,req,'gpt-test',null)<>'BUDGET_EXCEEDED' then raise exception 'unknown price';end if;
 if public.nexus_byok_reserve(u,c,r,req,'gpt-test',70)<>'BUDGET_EXCEEDED' then raise exception 'per request';end if;
 if public.nexus_byok_reserve(u,c,r,req,'gpt-test',60)<>'OK' then raise exception 'first';end if;
 if public.nexus_byok_reserve(u,c,r,req,'gpt-test',10)<>'DUPLICATE' then raise exception 'replay';end if;
 if public.nexus_byok_reserve(u,c,r,gen_random_uuid(),'gpt-test',41)<>'BUDGET_EXCEEDED' then raise exception 'day';end if;
 update public.nexus_provider_connections set budget=budget-'daily' where id=c;
 if public.nexus_byok_reserve(u,c,r,gen_random_uuid(),'gpt-test',51)<>'BUDGET_EXCEEDED' then raise exception 'month';end if;
 if public.nexus_byok_reserve(u,c,r,gen_random_uuid(),'gpt-test',50)<>'WARN' then raise exception 'warning';end if;
 if (public.nexus_byok_summary(u,now()-interval '1 day',now()+interval '1 day')->>'users')::int<>1 then raise exception 'summary';end if;
 delete from public.nexus_provider_connections where id=c;
 if exists(select from public.nexus_provider_credentials where connection_id=c) then raise exception 'credential retained';end if;
 if public.nexus_byok_reserve(u,c,r,gen_random_uuid(),'gpt-test',1)<>'CONNECTION_DISABLED' then raise exception 'deleted';end if;
end$$;
reset role;
