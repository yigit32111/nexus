set local lock_timeout='3s';
create index if not exists nexus_chats_recent_idx on public.nexus_chats(user_id,updated_at desc,id);
-- Keep the exposed function unprivileged. The private helper accepts no user input,
-- always uses the verified subject and preserves the existing 20 second throttle.
create schema if not exists nexus_private;
revoke all on schema nexus_private from public,anon;
grant usage on schema nexus_private to authenticated;
create or replace function nexus_private.touch_presence() returns void
language sql security definer set search_path='' as $$
 insert into public.nexus_presence(user_id)
 select auth.uid() where auth.uid() is not null
 on conflict(user_id) do update set seen_at=now()
 where public.nexus_presence.seen_at < now()-interval '20 seconds';
$$;
revoke all on function nexus_private.touch_presence() from public,anon;
grant execute on function nexus_private.touch_presence() to authenticated;
create or replace function public.nexus_touch_presence() returns void
language sql security invoker set search_path='' as $$
 select nexus_private.touch_presence();
$$;
revoke all on function public.nexus_touch_presence() from public,anon;
grant execute on function public.nexus_touch_presence() to authenticated;

create or replace function public.nexus_begin_chat_turn(
 p_user uuid,p_id uuid,p_chat text,p_expected timestamptz,p_new boolean,
 p_title text,p_messages jsonb,p_project uuid,p_pinned boolean,p_archived boolean
) returns text language plpgsql security invoker set search_path = '' as $$
declare j public.nexus_chat_turns%rowtype; c public.nexus_chats%rowtype;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text, 70804));
 select * into j from public.nexus_chat_turns where user_id=p_user for update;
 if found then
  if j.id=p_id then return 'existing'; end if;
  if j.status='running' then return 'busy'; end if;
 end if;
 if jsonb_typeof(p_messages) is distinct from 'array' or jsonb_array_length(p_messages)<2 or
    not (p_messages @> jsonb_build_array(jsonb_build_object('id',p_id::text,'role','assistant','serverTurnId',p_id::text,'pendingTurn',true))) then
  return 'invalid';
 end if;
 if octet_length(p_messages::text)>8388608 then return 'too_large'; end if;
 select * into c from public.nexus_chats where id=p_chat and user_id=p_user for update;
 if found then
  if p_new or c.updated_at is distinct from p_expected then return 'conflict'; end if;
  update public.nexus_chats set title=p_title,messages=p_messages,project_id=p_project,
    pinned=p_pinned,archived=p_archived,updated_at=greatest(clock_timestamp(),c.updated_at+interval '1 millisecond')
   where id=p_chat and user_id=p_user;
 elsif p_new then
  insert into public.nexus_chats(id,user_id,title,messages,project_id,pinned,archived,updated_at)
   values(p_chat,p_user,p_title,p_messages,p_project,p_pinned,p_archived,clock_timestamp())
   on conflict(id) do nothing;
  if not found then return 'conflict'; end if;
 else return 'conflict';
 end if;
 insert into public.nexus_chat_turns(user_id,id,chat_id,status,expires_at)
 values(p_user,p_id,p_chat,'running',clock_timestamp()+interval '10 minutes')
 on conflict(user_id) do update set id=excluded.id,chat_id=excluded.chat_id,status=excluded.status,expires_at=excluded.expires_at;
 return 'started';
end;
$$;

revoke all on function public.nexus_begin_chat_turn(uuid,uuid,text,timestamptz,boolean,text,jsonb,uuid,boolean,boolean) from public,anon,authenticated;
grant execute on function public.nexus_begin_chat_turn(uuid,uuid,text,timestamptz,boolean,text,jsonb,uuid,boolean,boolean) to service_role;
