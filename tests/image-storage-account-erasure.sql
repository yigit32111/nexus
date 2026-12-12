-- Isolated fixture only; never delete production users.
begin;
insert into auth.users(id) values
 ('40000000-0000-4000-8000-000000000001'),
 ('40000000-0000-4000-8000-000000000002');
insert into public.nexus_image_storage_accounts(user_id) values ('40000000-0000-4000-8000-000000000001');
delete from auth.users where id='40000000-0000-4000-8000-000000000001';
do $$
declare u uuid:='40000000-0000-4000-8000-000000000002';
 a uuid:='40000000-0000-4000-8000-000000000003';
begin
 if exists(select 1 from public.nexus_image_storage_accounts where user_id='40000000-0000-4000-8000-000000000001') then raise exception 'empty account not removed'; end if;
 if not public.nexus_image_storage_reserve(u,a,1024) then raise exception 'fixture reserve failed'; end if;
 begin
  delete from auth.users where id=u;
  raise exception 'account with pending asset must not be deleted';
 exception when foreign_key_violation or restrict_violation then null;
 end;
 if not exists(select 1 from auth.users where id=u) then raise exception 'account removed despite pending asset'; end if;
 if not exists(select 1 from public.nexus_image_storage_assets where id=a and user_id=u) then raise exception 'reservation lost'; end if;
 if not public.nexus_image_storage_release_unused(u,a) then raise exception 'fixture release failed'; end if;
 delete from auth.users where id=u;
 if exists(select 1 from public.nexus_image_storage_accounts where user_id=u) then raise exception 'empty account not removed after release'; end if;
end $$;
rollback;
