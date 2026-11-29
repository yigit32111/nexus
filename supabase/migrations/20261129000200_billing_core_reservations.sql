-- Use the same daily reservation ledger for subscription-funded paid chat.
create function public.nexus_billing_reserve_tracked(p_user uuid,p_request uuid,p_model text,p_amount bigint,p_extra boolean)
returns boolean language plpgsql set search_path='' as $$
begin
  if not public.nexus_billing_reserve(p_user,p_request,p_model,p_amount,p_extra) then return false; end if;
  insert into public.nexus_core_chat_holds(id,user_id,day,amount)
    values(p_request,p_user,(transaction_timestamp() at time zone 'UTC')::date,p_amount);
  return true;
end $$;

create function public.nexus_billing_settle_tracked(p_request uuid,p_actual bigint)
returns void language plpgsql set search_path='' as $$
declare u uuid;
begin
  select user_id into strict u from public.nexus_core_chat_holds where id=p_request;
  perform pg_advisory_xact_lock(hashtextextended(u::text,0));
  perform public.nexus_billing_settle(p_request,p_actual);
  perform public.nexus_core_chat_settle(p_request,p_actual);
end $$;

revoke all on function public.nexus_billing_reserve_tracked(uuid,uuid,text,bigint,boolean),public.nexus_billing_settle_tracked(uuid,bigint) from public,anon,authenticated;
grant execute on function public.nexus_billing_reserve_tracked(uuid,uuid,text,bigint,boolean),public.nexus_billing_settle_tracked(uuid,bigint) to service_role;
