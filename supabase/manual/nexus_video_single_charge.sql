-- Manual draft, requires existing video credit ledger. Conservative global single outstanding charge.
begin;
create or replace function public.nexus_video_credit_reserve(p_user uuid,p_request uuid,p_hash text,p_model text,p_amount bigint)
returns boolean language plpgsql security invoker set search_path='' as $$
declare h uuid:=gen_random_uuid();
begin
 if p_user is null or p_request is null or p_hash is null or p_hash !~ '^[0-9a-f]{64}$'
 or p_model is null or length(p_model)>180 or p_model !~ '^[a-zA-Z0-9._-]+/[a-zA-Z0-9._-]+(:[a-zA-Z0-9._-]+)?$'
 or p_amount is null or p_amount not between 1 and 5000000 then return false; end if;
 -- A fresh read-committed snapshot is required after acquiring the global lock.
 if current_setting('transaction_isolation')<>'read committed' then return false; end if;
 perform pg_advisory_xact_lock(178904211,1);
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
 -- An unresolved or inconsistent previous charge blocks every new video reservation.
 if exists(
  select 1 from public.nexus_video_jobs j
  left join public.nexus_video_credit_links k on k.user_id=j.user_id and k.request_id=j.request_id
  left join public.nexus_billing_holds h on h.id=k.hold_id and h.user_id=j.user_id
  left join public.nexus_core_chat_holds c on c.id=k.hold_id and c.user_id=j.user_id
  where j.state in ('submitting','unknown','active')
     or h.actual is null or c.actual is null
     or h.actual is distinct from c.actual or h.amount is distinct from k.reserved_microusd
     or c.amount is distinct from k.reserved_microusd or h.actual<0 or h.actual>k.reserved_microusd
 ) then return false; end if;
 if not exists(select 1 from public.nexus_billing_environment where id=true and mode='live') then return false; end if;
 if exists(select 1 from public.nexus_video_jobs where user_id=p_user and request_id=p_request) then return false; end if;
 -- Reuse subscription credits and shared core limits; extra credit is never selected automatically.
 if not public.nexus_billing_reserve_tracked(p_user,h,p_model,p_amount,false) then return false; end if;
 if not public.nexus_video_job_claim(p_user,p_request,p_hash) then
  raise exception 'video claim changed'; -- rolls back the entire hold
 end if;
 insert into public.nexus_video_credit_links(user_id,request_id,hold_id,reserved_microusd)
 values(p_user,p_request,h,p_amount);
 return true;
end $$;
revoke all on function public.nexus_video_credit_reserve(uuid,uuid,text,text,bigint) from public,anon,authenticated;
grant execute on function public.nexus_video_credit_reserve(uuid,uuid,text,text,bigint) to service_role;
commit;
