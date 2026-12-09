begin;
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000021'),('00000000-0000-4000-8000-000000000022'),('00000000-0000-4000-8000-000000000023');
update public.nexus_core_limits set paid_enabled=false,user_budget_microusd=500000,global_budget_microusd=2000000 where id=true;
set local role service_role;
do $$
declare
 o uuid:='00000000-0000-4000-8000-000000000021';
 u uuid:='00000000-0000-4000-8000-000000000022';
 v uuid:='00000000-0000-4000-8000-000000000023';
 r uuid:=gen_random_uuid();
begin
 if has_table_privilege('authenticated','public.nexus_gift_pro','select') or has_function_privilege('authenticated','public.nexus_gift_pro_grant(uuid,uuid,integer,bigint)','execute') or has_function_privilege('anon','public.nexus_gift_pro_reserve(uuid,uuid,bigint)','execute') then raise exception 'client privilege'; end if;
 if public.nexus_gift_pro_grant(o,u,365,500000) or public.nexus_gift_pro_grant(o,o,7,500000) then raise exception 'invalid grant'; end if;
 if not public.nexus_gift_pro_grant(o,u,7,500000) then raise exception 'grant failed'; end if;
 if public.nexus_gift_pro_grant(o,u,7,500000) then raise exception 'stacked grant'; end if;
 if public.nexus_gift_pro_reserve(v,gen_random_uuid(),1) or public.nexus_reserve_request(u,'chat',1) then raise exception 'access leaked'; end if;
 if not public.nexus_gift_pro_reserve(u,r,400000) then raise exception 'reservation failed'; end if;
 if public.nexus_gift_pro_reserve(u,gen_random_uuid(),100001) then raise exception 'overdraft'; end if;
 perform public.nexus_gift_pro_settle(r,300000);
 perform public.nexus_gift_pro_settle(r,300000);
 if (public.nexus_gift_pro_status(u)->>'remaining')::bigint<>200000 then raise exception 'settlement mismatch'; end if;
 if (public.nexus_core_chat_remaining(u))<>200000 then raise exception 'daily quota mismatch'; end if;
 if not public.nexus_gift_pro_revoke(o,u) then raise exception 'revoke failed'; end if;
 if public.nexus_gift_pro_reserve(u,gen_random_uuid(),1) or (public.nexus_gift_pro_status(u)->>'active')::boolean then raise exception 'revoked access'; end if;
 if not public.nexus_gift_pro_grant(o,v,7,1000000) then raise exception 'second grant failed'; end if;
 if public.nexus_gift_pro_reserve(v,gen_random_uuid(),500001) then raise exception 'request cap bypassed'; end if;
 if not public.nexus_gift_pro_reserve(v,gen_random_uuid(),500000) then raise exception 'second account reserve failed'; end if;
 if public.nexus_gift_pro_reserve(v,gen_random_uuid(),1) then raise exception 'daily budget bypass'; end if;
end $$;
rollback;
