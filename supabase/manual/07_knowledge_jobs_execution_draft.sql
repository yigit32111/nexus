-- Draft: apply only after 07_knowledge_jobs_draft.sql and authenticated verification.
-- Source and consent projections permit version-checked service RPCs without
-- granting service_role access to document content or the private prefs blob.
begin;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
grant usage on schema extensions to service_role;
alter table public.nexus_gem_docs add column knowledge_source_hash text
 generated always as (encode(extensions.digest('v4:nemotron-3.5-embed-1b:1024:search-query-document:sentence-v1' || E'\n' || content,'sha256'),'hex')) stored;
alter table public.nexus_user_settings add column knowledge_semantic_allowed boolean
 generated always as (coalesce(prefs->'semanticEmbeddings'='true'::jsonb,false)) stored;
-- UPDATE only on generated columns permits row locking; clients cannot set
-- those columns to arbitrary values, and underlying source/prefs stay read-only.
grant select (knowledge_source_hash),update (knowledge_source_hash) on public.nexus_gem_docs to service_role;
grant select (user_id,knowledge_semantic_allowed),update (knowledge_semantic_allowed) on public.nexus_user_settings to service_role;

create function public.nexus_knowledge_prepare_scope(p_user uuid,p_gem text)
returns integer language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
 if p_user is null or p_gem is null or char_length(p_gem) not between 1 and 100 then return 0; end if;
 if not exists(select 1 from public.nexus_user_settings s where s.user_id=p_user and s.knowledge_semantic_allowed for share) then return 0; end if;
 -- A pending or terminal job can be refreshed only for a different source
 -- version; never retry same-version blocked or an in-flight claim.
 insert into public.nexus_knowledge_jobs as j(doc_id,user_id,gem_id,source_hash)
 select d.id,d.user_id,d.gem_id,d.knowledge_source_hash
 from public.nexus_gem_docs d
 left join public.nexus_knowledge_jobs old on old.doc_id=d.id
 where d.user_id=p_user and d.gem_id=p_gem
 and (old.doc_id is null or (old.source_hash<>d.knowledge_source_hash and old.state<>'claimed' and old.user_id=d.user_id and old.gem_id=d.gem_id))
 order by d.id limit 120
 on conflict(doc_id) do update set source_hash=excluded.source_hash,state='pending',claim_token=null,updated_at=now()
 where j.user_id=excluded.user_id and j.gem_id=excluded.gem_id and j.source_hash<>excluded.source_hash and j.state<>'claimed';
 get diagnostics n=row_count;
 return n;
end $$;

create function public.nexus_knowledge_active(p_user uuid,p_gem text,p_doc text,p_hash text,p_token uuid)
returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.nexus_knowledge_jobs j
 join public.nexus_gem_docs d on d.id=j.doc_id and d.user_id=j.user_id and d.gem_id=j.gem_id
 join public.nexus_user_settings s on s.user_id=j.user_id
 where j.user_id=p_user and j.gem_id=p_gem and j.doc_id=p_doc and j.state='claimed'
 and j.source_hash=p_hash and j.claim_token=p_token and d.knowledge_source_hash=p_hash and s.knowledge_semantic_allowed);
$$;

-- Lock the verified current source, setting and claim in the writing transaction.
-- Caller-supplied rows contain only passage index/hash/vector; all ownership fields
-- and the model come from the verified claim, never from the payload.
create function public.nexus_knowledge_write_batch(p_user uuid,p_gem text,p_doc text,p_hash text,p_token uuid,p_rows jsonb)
returns boolean language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
 if jsonb_typeof(p_rows) is distinct from 'array' then return false; end if;
 if jsonb_array_length(p_rows) not between 1 and 8 or octet_length(p_rows::text)>250000 then return false; end if;
 if exists(select 1 from jsonb_array_elements(p_rows) x
 where jsonb_typeof(x) is distinct from 'object' or jsonb_typeof(x->'passage_index') is distinct from 'number'
 or (x->>'passage_index') !~ '^(0|[1-9][0-9]?|1[01][0-9])$'
 or jsonb_typeof(x->'content_hash') is distinct from 'string' or (x->>'content_hash') !~ '^[a-f0-9]{64}$'
 or jsonb_typeof(x->'embedding') is distinct from 'string') then return false; end if;
 if (select count(distinct x->>'passage_index') from jsonb_array_elements(p_rows) x)<>jsonb_array_length(p_rows) then return false; end if;
 if not exists(select 1 from public.nexus_knowledge_jobs j
 join public.nexus_gem_docs d on d.id=j.doc_id and d.user_id=j.user_id and d.gem_id=j.gem_id
 join public.nexus_user_settings s on s.user_id=j.user_id
 where j.user_id=p_user and j.gem_id=p_gem and j.doc_id=p_doc and j.state='claimed' and j.source_hash=p_hash
 and j.claim_token=p_token and d.knowledge_source_hash=p_hash and s.knowledge_semantic_allowed
 for update of j for share of d,s) then return false; end if;
 insert into public.nexus_gem_passage_vectors_v4 as v(doc_id,user_id,gem_id,passage_index,content_hash,model_id,embedding,updated_at)
 select p_doc,p_user,p_gem,r.passage_index,r.content_hash,'nvidia/nemotron-3.5-embed-1b:free',r.embedding,now()
 from jsonb_populate_recordset(null::public.nexus_gem_passage_vectors_v4,p_rows) r
 on conflict(doc_id,passage_index,model_id) do update set content_hash=excluded.content_hash,embedding=excluded.embedding,updated_at=now()
 where v.user_id=excluded.user_id and v.gem_id=excluded.gem_id;
 get diagnostics n=row_count;
 if n<>jsonb_array_length(p_rows) then raise exception 'knowledge batch conflict'; end if;
 return true;
end $$;

create or replace function public.nexus_knowledge_finish(p_user uuid,p_gem text,p_doc text,p_hash text,p_token uuid,p_completed boolean)
returns boolean language plpgsql security invoker set search_path='' as $$
declare current_ok boolean:=false;
begin
 if p_token is null or p_completed is null then return false; end if;
 if p_completed then
  select true into current_ok from public.nexus_gem_docs d join public.nexus_user_settings s on s.user_id=d.user_id
  where d.id=p_doc and d.user_id=p_user and d.gem_id=p_gem and d.knowledge_source_hash=p_hash and s.knowledge_semantic_allowed
  for share of d,s;
 end if;
 update public.nexus_knowledge_jobs j set state=case when p_completed and coalesce(current_ok,false) then 'completed' else 'blocked' end,claim_token=null,updated_at=now()
 where j.user_id=p_user and j.gem_id=p_gem and j.doc_id=p_doc and j.source_hash=p_hash and j.state='claimed' and j.claim_token=p_token;
 return found and (not p_completed or coalesce(current_ok,false));
end $$;

revoke all on function public.nexus_knowledge_prepare_scope(uuid,text),public.nexus_knowledge_active(uuid,text,text,text,uuid),
 public.nexus_knowledge_write_batch(uuid,text,text,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.nexus_knowledge_prepare_scope(uuid,text),public.nexus_knowledge_active(uuid,text,text,text,uuid),
 public.nexus_knowledge_write_batch(uuid,text,text,text,uuid,jsonb) to service_role;
commit;

 or jsonb_typeof(x->'content_hash') is distinct from 'string' or (x->>'content_hash') !~ '^[a-f0-9]{64}$'
 or jsonb_typeof(x->'embedding') is distinct from 'string') then return false; end if;
 if not exists(select 1 from public.nexus_knowledge_jobs j
 join public.nexus_gem_docs d on d.id=j.doc_id and d.user_id=j.user_id and d.gem_id=j.gem_id
 join public.nexus_user_settings s on s.user_id=j.user_id
 where j.user_id=p_user and j.gem_id=p_gem and j.doc_id=p_doc and j.state='claimed' and j.source_hash=p_hash
 and j.claim_token=p_token and d.knowledge_source_hash=p_hash and s.knowledge_semantic_allowed
 for update of j for share of d,s) then return false; end if;
 insert into public.nexus_gem_passage_vectors_v4 as v(doc_id,user_id,gem_id,passage_index,content_hash,model_id,embedding,updated_at)
 select p_doc,p_user,p_gem,r.passage_index,r.content_hash,'nvidia/nemotron-3.5-embed-1b:free',r.embedding,now()
 from jsonb_populate_recordset(null::public.nexus_gem_passage_vectors_v4,p_rows) r
 on conflict(doc_id,passage_index,model_id) do update set content_hash=excluded.content_hash,embedding=excluded.embedding,updated_at=now()
 where v.user_id=excluded.user_id and v.gem_id=excluded.gem_id;
 get diagnostics n=row_count;
 return n=jsonb_array_length(p_rows);
end $$;

create or replace function public.nexus_knowledge_finish(p_user uuid,p_gem text,p_doc text,p_hash text,p_token uuid,p_completed boolean)
returns boolean language plpgsql security invoker set search_path='' as $$
declare current_ok boolean:=false;
begin
 if p_token is null or p_completed is null then return false; end if;
 if p_completed then
  select true into current_ok from public.nexus_gem_docs d join public.nexus_user_settings s on s.user_id=d.user_id
  where d.id=p_doc and d.user_id=p_user and d.gem_id=p_gem and d.knowledge_source_hash=p_hash and s.knowledge_semantic_allowed
  for share of d,s;
 end if;
 update public.nexus_knowledge_jobs j set state=case when p_completed and coalesce(current_ok,false) then 'completed' else 'blocked' end,claim_token=null,updated_at=now()
 where j.user_id=p_user and j.gem_id=p_gem and j.doc_id=p_doc and j.source_hash=p_hash and j.state='claimed' and j.claim_token=p_token;
 return found and (not p_completed or coalesce(current_ok,false));
end $$;

revoke all on function public.nexus_knowledge_prepare_scope(uuid,text),public.nexus_knowledge_active(uuid,text,text,text,uuid),
 public.nexus_knowledge_write_batch(uuid,text,text,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.nexus_knowledge_prepare_scope(uuid,text),public.nexus_knowledge_active(uuid,text,text,text,uuid),
 public.nexus_knowledge_write_batch(uuid,text,text,text,uuid,jsonb) to service_role;
commit;
