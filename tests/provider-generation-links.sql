begin;
insert into public.nexus_usage_logs(id,prompt_tokens,completion_tokens) values
 ('70000000-0000-4000-8000-000000000001',0,0),
 ('70000000-0000-4000-8000-000000000002',0,0);
set local role service_role;
do $$
begin
 if has_table_privilege('anon','public.nexus_provider_generation_links','SELECT,INSERT,UPDATE,DELETE')
 or has_table_privilege('authenticated','public.nexus_provider_generation_links','SELECT,INSERT,UPDATE,DELETE') then
  raise exception 'provider metadata exposed';
 end if;
 insert into public.nexus_provider_generation_links(operation_id,provider_generation_id)
 values('70000000-0000-4000-8000-000000000001','gen-fixture');
 begin
  insert into public.nexus_provider_generation_links(operation_id,provider_generation_id)
  values('70000000-0000-4000-8000-000000000002','gen-fixture');
  raise exception 'duplicate provider id accepted';
 exception when unique_violation then null; end;
 begin
  insert into public.nexus_provider_generation_links(operation_id,provider_generation_id)
  values('70000000-0000-4000-8000-000000000002','https://invalid.example');
  raise exception 'invalid provider id accepted';
 exception when check_violation then null; end;
 begin
  insert into public.nexus_provider_generation_links(operation_id,provider_generation_id)
  values('70000000-0000-4000-8000-000000000003','gen-orphan');
  raise exception 'orphan link accepted';
 exception when foreign_key_violation then null; end;
end $$;
reset role;
delete from public.nexus_usage_logs where id='70000000-0000-4000-8000-000000000001';
do $$ begin
 if exists(select 1 from public.nexus_provider_generation_links where operation_id='70000000-0000-4000-8000-000000000001') then raise exception 'link retained after usage deletion'; end if;
end $$;
rollback;
