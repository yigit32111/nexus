-- Additive migration. Service-role only; all routes authenticate before calling these RPCs.
create table if not exists public.nexus_chat_turns (
 user_id uuid primary key references auth.users(id) on delete cascade,
 id uuid not null,
 chat_id text not null references public.nexus_chats(id) on delete cascade,
 status text not null check (status in ('running','completed','failed','cancelled','interrupted','image')),
 expires_at timestamptz not null
);
create index if not exists nexus_chat_turns_chat_id_idx on public.nexus_chat_turns(chat_id);
alter table public.nexus_chat_turns enable row level security;
revoke all on table public.nexus_chat_turns from public, anon, authenticated;
grant select,insert,update,delete on table public.nexus_chat_turns to service_role;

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

create or replace function public.nexus_checkpoint_chat_turn(
 p_user uuid,p_id uuid,p_status text,p_message jsonb
) returns boolean language plpgsql security invoker set search_path = '' as $$
declare j public.nexus_chat_turns%rowtype;
begin
 if p_status not in ('running','completed','failed','cancelled','interrupted','image') or
  jsonb_typeof(p_message) is distinct from 'object' or
  octet_length(p_message::text)>650000 or p_message->>'id' is distinct from p_id::text or
  p_message->>'serverTurnId' is distinct from p_id::text or p_message->>'role' is distinct from 'assistant' then return false; end if;
 select * into j from public.nexus_chat_turns where user_id=p_user and id=p_id and status='running' for update;
 if not found or (j.expires_at<=clock_timestamp() and p_status not in ('interrupted','cancelled')) then return false; end if;
 update public.nexus_chats c set
  messages=(select jsonb_agg(case when elem->>'id'=p_id::text and elem->>'serverTurnId'=p_id::text and elem->>'pendingTurn'='true'
    then (elem || p_message || jsonb_build_object('pendingTurn',p_status='running')) else elem end order by ord)
    from jsonb_array_elements(c.messages) with ordinality as m(elem,ord)),
  updated_at=greatest(clock_timestamp(),c.updated_at+interval '1 millisecond')
 where c.id=j.chat_id and c.user_id=p_user and c.messages @> jsonb_build_array(jsonb_build_object('id',p_id::text,'serverTurnId',p_id::text,'pendingTurn',true));
 if not found then
  update public.nexus_chat_turns set status='interrupted' where user_id=p_user and id=p_id;
  return false;
 end if;
 update public.nexus_chat_turns set status=p_status where user_id=p_user and id=p_id;
 return true;
end;
$$;
revoke all on function public.nexus_begin_chat_turn(uuid,uuid,text,timestamptz,boolean,text,jsonb,uuid,boolean,boolean) from public,anon,authenticated;
revoke all on function public.nexus_checkpoint_chat_turn(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.nexus_begin_chat_turn(uuid,uuid,text,timestamptz,boolean,text,jsonb,uuid,boolean,boolean) to service_role;
grant execute on function public.nexus_checkpoint_chat_turn(uuid,uuid,text,jsonb) to service_role;
