-- Run only in an isolated PostgreSQL fixture after applying 07_provider_generation_id_draft.sql.
-- This metadata-only test does not write or read user records.
do $$
declare t regclass := to_regclass('public.nexus_provider_generation_links');
begin
 if t is null then raise exception 'correlation table missing'; end if;
 if not exists(select 1 from pg_class where oid=t and relrowsecurity) then raise exception 'RLS missing'; end if;
 if exists(select 1 from pg_policy where polrelid=t) then raise exception 'unexpected row policies'; end if;
 if has_table_privilege('anon',t,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') or
    has_table_privilege('authenticated',t,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
 then raise exception 'client table access'; end if;
 if not has_table_privilege('service_role',t,'SELECT') or not has_table_privilege('service_role',t,'INSERT')
 then raise exception 'missing service access'; end if;
 if has_table_privilege('service_role',t,'UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
 then raise exception 'excess service access'; end if;
 if not exists(select 1 from pg_constraint where conrelid=t and contype='f' and confrelid='public.nexus_usage_logs'::regclass and confdeltype='c')
 then raise exception 'usage deletion cascade missing'; end if;
 if not exists(select 1 from pg_constraint where conrelid=t and contype='p' and pg_get_constraintdef(oid)='PRIMARY KEY (operation_id)')
 then raise exception 'operation primary key missing'; end if;
 if not exists(select 1 from pg_constraint where conrelid=t and contype='u' and pg_get_constraintdef(oid)='UNIQUE (provider_generation_id)')
 then raise exception 'provider identity uniqueness missing'; end if;
end $$;
