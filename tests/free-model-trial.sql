begin;
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000081'),('00000000-0000-4000-8000-000000000082');
update public.nexus_core_limits set paid_enabled=true;
set local role service_role;
do $$
declare
 u uuid:='00000000-0000-4000-8000-000000000081';
 v uuid:='00000000-0000-4000-8000-000000000082';
 first_request uuid:=gen_random_uuid();
begin
 if has_table_privilege('authenticated','public.nexus_free_trials','select,insert,update,delete')
   or has_table_privilege('anon','public.nexus_free_trials','select,insert,update,delete')
   or has_function_privilege('anon','public.nexus_free_trial(uuid,uuid,boolean)','execute')
   or has_function_privilege('authenticated','public.nexus_free_trial(uuid,uuid,boolean)','execute')
 then raise exception 'trial privacy'; end if;
 insert into public.nexus_usage_logs(user_id,model,provider,feature,prompt_tokens,completion_tokens)
 values(u,'auto','OPENROUTER','chat',5000000,900000);
 if public.nexus_free_trial(u,null,false)<>5 then raise exception 'backfill'; end if;
 if public.nexus_free_trial(u,first_request,false)<>4 or public.nexus_free_trial(u,first_request,false)<>4
 then raise exception 'retry'; end if;
 if not public.nexus_reserve_request(u,'chat',0) then raise exception 'legacy token gate'; end if;
 for i in 2..5 loop
  if public.nexus_free_trial(u,gen_random_uuid(),false)<>5-i then raise exception 'slot %',i; end if;
 end loop;
 if public.nexus_free_trial(u,gen_random_uuid(),false)<>-1 or public.nexus_free_trial(u,null,false)<>0
 or public.nexus_free_trial(v,null,false)<>5 then raise exception 'five per account'; end if;
 delete from public.nexus_free_trials where user_id=u and request_id=first_request;
 if public.nexus_free_trial(u,null,false)<>1 or public.nexus_free_trial(u,gen_random_uuid(),false)<>0 then raise exception 'release'; end if;
 perform public.nexus_billing_mode('test');
 perform public.nexus_billing_subscription('trial-pro',u,'pro','active',now(),now()+interval '1 month');
 perform public.nexus_billing_grant('trial-grant',u,'trial-pro',now(),2000000,false);
 if public.nexus_free_trial(u,gen_random_uuid(),false)<>-2 then raise exception 'subscribe'; end if;
 if public.nexus_reserve_request(u,'chat',0) then raise exception 'subscriber windows'; end if;
 if (select count(*) from public.nexus_free_trials where user_id=u)<>5 then raise exception 'subscription changed trials'; end if;
 perform public.nexus_free_trial(v,gen_random_uuid(),false);
end $$;
reset role;
delete from auth.users where id='00000000-0000-4000-8000-000000000082';
do $$ begin
 if exists(select from public.nexus_free_trials where user_id='00000000-0000-4000-8000-000000000082') then raise exception 'trials did not cascade'; end if;
end $$;
rollback;
