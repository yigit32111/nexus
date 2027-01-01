-- Disposable Virginia fixture only. Every change rolls back.
begin;
reset role;
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000071'),('00000000-0000-4000-8000-000000000072');
update public.nexus_core_limits set paid_enabled=true;
set local role service_role;
do $$
declare
 u uuid:='00000000-0000-4000-8000-000000000071';
 v uuid:='00000000-0000-4000-8000-000000000072';
 r uuid:=gen_random_uuid();
 b jsonb;
begin
 if has_function_privilege('authenticated','public.nexus_chat_windows(uuid)','execute')
 or has_table_privilege('anon','public.nexus_chat_admissions','select') then raise exception 'usage privacy'; end if;
 if public.nexus_left_pct(1,500000)<>0.1 or public.nexus_left_pct(0,1)<>0 then raise exception 'rounding'; end if;
 perform public.nexus_billing_mode('test');
 perform public.nexus_billing_subscription('window-pro',u,'pro','active',now(),now()+interval '1 month');
 perform public.nexus_billing_grant('window-grant',u,'window-pro',now(),2000000,false);
 perform public.nexus_billing_grant('window-pack',u,null,now(),1500000,false);
 if (public.nexus_chat_windows(u)->>'dailyCap')::int<>150 then raise exception 'plan'; end if;
 if not public.nexus_billing_reserve_tracked(u,r,'model',40000,false) then raise exception 'hold'; end if;
 if public.nexus_billing_reserve_tracked(u,gen_random_uuid(),'model',1,true) then raise exception 'pack bypass'; end if;
 perform public.nexus_billing_settle_tracked(r,10000);
 perform public.nexus_billing_settle_tracked(r,10000);
 b:=public.nexus_billing_balance(u);
 if (b->>'spendable')::int<>30000 or (b->>'monthly')::int<>1990000 or (b->>'extra')::int<>1500000
 or (b#>>'{limits,paidFive}')::numeric<>75 or (b#>>'{limits,paidWeek}')::numeric<>98 then raise exception 'settlement %',b; end if;
 insert into public.nexus_chat_admissions(user_id,admitted_at) select v,now()-interval '5 hours' from generate_series(1,30);
 if not public.nexus_reserve_request(v,'chat',0) then raise exception '5h boundary'; end if;
 insert into public.nexus_chat_admissions(user_id) select v from generate_series(1,29);
 if public.nexus_reserve_request(v,'chat',0) then raise exception 'free limit'; end if;
 if not public.nexus_reserve_request(u,'chat',0) then raise exception 'account isolation'; end if;
 perform public.nexus_billing_subscription('window-plus',v,'plus','active',now(),now()+interval '1 month');
 perform public.nexus_billing_grant('window-grant-plus',v,'window-plus',now(),5000000,false);
 b:=public.nexus_billing_balance(v);
 if (b->>'spendable')::int<>100000 or (b#>>'{limits,day}')::numeric<>99.7
 or (b#>>'{limits,five}')::numeric<>80 then raise exception 'plus %',b; end if;
 insert into public.nexus_usage_logs(user_id,model,provider,feature,prompt_tokens,completion_tokens,created_at)
 values(u,'model','OPENROUTER','chat',100000,145760,now()),
       (v,'model','OPENROUTER','chat',11468799,1,now()-interval '6 hours'),
       (u,'model','OPENROUTER','chat',9999999,0,now()-interval '168 hours');
 if public.nexus_reserve_request(u,'chat',0) or public.nexus_reserve_request(v,'chat',0) then raise exception 'token cap'; end if;
 b:=public.nexus_chat_windows(u);
 if (b->>'five')::numeric<>0 or (b->>'week')::numeric<=0 or (b->>'input')::int<>100000 then raise exception 'rolling boundary %',b; end if;
end $$;
rollback;
