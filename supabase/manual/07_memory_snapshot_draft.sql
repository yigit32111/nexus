-- Alpha 4: server-only, revisioned memory snapshot. Do not apply or migrate existing data yet.
begin;
create table public.nexus_memory_snapshots(
 user_id uuid primary key references auth.users(id) on delete cascade,
 revision bigint not null check(revision between 1 and 9007199254740991),
 records jsonb not null check(jsonb_typeof(records)='array' and octet_length(records::text)<=131072),
 updated_at timestamptz not null default now()
);
alter table public.nexus_memory_snapshots enable row level security;
revoke all on public.nexus_memory_snapshots from public,anon,authenticated;
grant select,insert,update on public.nexus_memory_snapshots to service_role;

-- A future authenticated server route must derive p_user from a verified session.
-- 0 means no snapshot exists. NULL means invalid input or revision conflict, never a successful write.
create function public.nexus_memory_snapshot_write(p_user uuid,p_expected bigint,p_records jsonb)
returns bigint language plpgsql security invoker set search_path='' as $$
declare next_revision bigint;
begin
 if p_user is null or p_expected is null or p_expected not between 0 and 9007199254740990
 or p_records is null or jsonb_typeof(p_records)<>'array' or octet_length(p_records::text)>131072 then return null; end if;
 if jsonb_array_length(p_records)>100 then return null; end if;
 if exists(
  select 1 from jsonb_array_elements(p_records) as r(v)
  where jsonb_typeof(v)<>'object'
   or jsonb_typeof(v->'id') is distinct from 'string'
   or coalesce(v->>'id','') !~ '^[A-Za-z0-9_-]{1,128}$'
   or jsonb_typeof(v->'text') is distinct from 'string'
   or coalesce(char_length(btrim(v->>'text')),0) not between 1 and 240
   or char_length(v->>'text')>240
   or jsonb_typeof(v->'category') is distinct from 'string'
   or coalesce(v->>'category','') not in ('Profil','Tercih','Hedef','Proje','Diğer')
   or jsonb_typeof(v->'approved') is distinct from 'boolean'
   or jsonb_typeof(v->'createdAt') is distinct from 'number'
   or coalesce(v->>'createdAt','') !~ '^[0-9]{1,13}$'
 ) then return null; end if;
 if exists(select 1 from jsonb_array_elements(p_records) as r(v)
  where (v - array['id','text','category','approved','createdAt']::text[]) <> '{}'::jsonb) then return null; end if;
 if exists(select 1 from jsonb_array_elements(p_records) as r(v) group by v->>'id' having count(*)>1) then return null; end if;
 if p_expected=0 then
  insert into public.nexus_memory_snapshots(user_id,revision,records)
  values(p_user,1,p_records) on conflict(user_id) do nothing
  returning revision into next_revision;
 else
  update public.nexus_memory_snapshots set revision=revision+1,records=p_records,updated_at=now()
  where user_id=p_user and revision=p_expected returning revision into next_revision;
 end if;
 return next_revision;
end $$;
revoke all on function public.nexus_memory_snapshot_write(uuid,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.nexus_memory_snapshot_write(uuid,bigint,jsonb) to service_role;
commit;
