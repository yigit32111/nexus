-- Draft only: apply as a reviewed migration after local SQL and integration tests.
create table public.nexus_canvas_snapshots(
 user_id uuid primary key references auth.users(id) on delete cascade,
 revision bigint not null check(revision between 1 and 9007199254740991),
 doc jsonb check(doc is null or (jsonb_typeof(doc)='object' and octet_length(doc::text)<=2200000)),
 updated_at timestamptz not null default now()
);
alter table public.nexus_canvas_snapshots enable row level security;
revoke all on public.nexus_canvas_snapshots from public,anon,authenticated;
grant select,insert,update on public.nexus_canvas_snapshots to service_role;
-- SQL NULL is a deletion tombstone. Never physically delete a row to reset its revision.
create function public.nexus_canvas_snapshot_write(p_user uuid,p_expected bigint,p_doc jsonb)
returns bigint language plpgsql security invoker set search_path='' as $$
declare next_revision bigint;
begin
 if p_user is null or p_expected is null or p_expected not between 0 and 9007199254740990 then return null; end if;
 if p_doc='null'::jsonb then p_doc:=null; end if;
 if p_doc is not null then
  if jsonb_typeof(p_doc)<>'object' or octet_length(p_doc::text)>2200000 then return null; end if;
  if (p_doc - array['title','language','content','versions','activeVersionIndex']::text[])<>'{}'::jsonb
   or jsonb_typeof(p_doc->'title') is distinct from 'string'
   or char_length(p_doc->>'title')>512
   or jsonb_typeof(p_doc->'language') is distinct from 'string'
   or char_length(p_doc->>'language')>64
   or jsonb_typeof(p_doc->'content') is distinct from 'string'
   or octet_length(p_doc->>'content')>524288
   or jsonb_typeof(p_doc->'versions') is distinct from 'array'
   or jsonb_typeof(p_doc->'activeVersionIndex') is distinct from 'number'
   or coalesce(p_doc->>'activeVersionIndex','') !~ '^[0-9]{1,2}$' then return null; end if;
  if jsonb_array_length(p_doc->'versions') not between 1 and 20
   or (p_doc->>'activeVersionIndex')::integer>=jsonb_array_length(p_doc->'versions') then return null; end if;
  if exists(select 1 from jsonb_array_elements(p_doc->'versions') with ordinality as r(v,n)
   where jsonb_typeof(v)<>'object'
    or (v - array['id','label','content','createdAt']::text[])<>'{}'::jsonb
    or jsonb_typeof(v->'id') is distinct from 'string'
    or coalesce(v->>'id','') !~ '^[A-Za-z0-9_-]{1,128}$'
    or jsonb_typeof(v->'label') is distinct from 'string'
    or coalesce(v->>'label','')<>('v'||n::text)
    or jsonb_typeof(v->'content') is distinct from 'string'
    or jsonb_typeof(v->'createdAt') is distinct from 'number'
    or coalesce(v->>'createdAt','') !~ '^[0-9]{1,16}$'
  ) then return null; end if;
  if exists(select 1 from jsonb_array_elements(p_doc->'versions') as r(v) group by v->>'id' having count(*)>1)
   or (select coalesce(sum(octet_length(v->>'content')),0) from jsonb_array_elements(p_doc->'versions') as r(v))>524288 then return null; end if;
 end if;
 if p_expected=0 then
  insert into public.nexus_canvas_snapshots(user_id,revision,doc) values(p_user,1,p_doc)
  on conflict(user_id) do nothing returning revision into next_revision;
 else
  update public.nexus_canvas_snapshots set revision=revision+1,doc=p_doc,updated_at=now()
  where user_id=p_user and revision=p_expected returning revision into next_revision;
 end if;
 return next_revision;
end $$;
revoke all on function public.nexus_canvas_snapshot_write(uuid,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.nexus_canvas_snapshot_write(uuid,bigint,jsonb) to service_role;
