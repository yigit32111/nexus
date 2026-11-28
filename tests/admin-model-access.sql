begin;
insert into auth.users(id) values
  ('00000000-0000-4000-8000-000000000010'),
  ('00000000-0000-4000-8000-000000000011');
insert into public.nexus_admin_model_access(user_id) values ('00000000-0000-4000-8000-000000000010');
set local role service_role;
do $$
declare
  allowed uuid := '00000000-0000-4000-8000-000000000010';
  regular uuid := '00000000-0000-4000-8000-000000000011';
begin
  if not public.nexus_reserve_request(allowed, 'chat', 150000) then raise exception 'granted account denied'; end if;
  if public.nexus_reserve_request(allowed, 'chat', 110000) then raise exception 'daily cost limit bypassed'; end if;
  if public.nexus_reserve_request(allowed, 'image', 1) then raise exception 'image access leaked'; end if;
  if public.nexus_reserve_request(regular, 'chat', 1) then raise exception 'ungranted account allowed'; end if;
  if not public.nexus_reserve_request(regular, 'chat', 0) then raise exception 'free chat disabled'; end if;
  if has_table_privilege('authenticated','public.nexus_admin_model_access','select')
    or has_function_privilege('authenticated','public.nexus_reserve_request(uuid,text,bigint)','execute') then
    raise exception 'access exposed to client';
  end if;
end;
$$;
rollback;
