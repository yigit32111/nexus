-- Installed gated Alpha 4 job queue; no automatic work or provider calls.
set local lock_timeout='5s';
set local statement_timeout='30s';
create table public.nexus_knowledge_jobs(
 doc_id text primary key references public.nexus_gem_docs(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 gem_id text not null check(char_length(gem_id) between 1 and 100),
 source_hash text not null check(source_hash ~ '^[a-f0-9]{64}$'),
 state text not null default 'pending' check(state in ('pending','claimed','completed','blocked')),
 claim_token uuid,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check((state='claimed')=(claim_token is not null))
);
create index nexus_knowledge_jobs_pending_scope on public.nexus_knowledge_jobs(user_id,gem_id,created_at,doc_id) where state='pending';
alter table public.nexus_knowledge_jobs enable row level security;
revoke all on public.nexus_knowledge_jobs from public,anon,authenticated;
grant select,insert,update on public.nexus_knowledge_jobs to service_role;
grant select (id,user_id,gem_id) on public.nexus_gem_docs to service_role;

-- Authenticated server must verify account and explicit embedding consent before enqueue.
-- A new source version needs explicit review, not a blind overwrite of an in-flight job.
create function public.nexus_knowledge_enqueue(p_user uuid,p_gem text,p_doc text,p_hash text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_user is null or p_gem is null or char_length(p_gem) not between 1 and 100
 or p_doc is null or char_length(p_doc) not between 1 and 200 or p_hash is null or p_hash !~ '^[a-f0-9]{64}$' then return false; end if;
 insert into public.nexus_knowledge_jobs(doc_id,user_id,gem_id,source_hash)
 select d.id,d.user_id,d.gem_id,p_hash from public.nexus_gem_docs d
 where d.id=p_doc and d.user_id=p_user and d.gem_id=p_gem
 on conflict(doc_id) do nothing;
 return exists(select 1 from public.nexus_knowledge_jobs j
 join public.nexus_gem_docs d on d.id=j.doc_id and d.user_id=j.user_id and d.gem_id=j.gem_id
 where j.doc_id=p_doc and j.user_id=p_user and j.gem_id=p_gem and j.source_hash=p_hash);
end $$;

-- One claim per invocation. No expired lease retry: uncertain external work must be reviewed.
create function public.nexus_knowledge_claim(p_user uuid,p_gem text,p_token uuid)
returns table(doc_id text,source_hash text) language sql security invoker set search_path='' as $$
 with next_job as (
  select j.doc_id from public.nexus_knowledge_jobs j
  join public.nexus_gem_docs d on d.id=j.doc_id and d.user_id=j.user_id and d.gem_id=j.gem_id
  where j.user_id=p_user and j.gem_id=p_gem and j.state='pending' and p_token is not null
  order by j.created_at,j.doc_id limit 1 for update of j skip locked
 )
 update public.nexus_knowledge_jobs j set state='claimed',claim_token=p_token,updated_at=now()
 from next_job n where j.doc_id=n.doc_id returning j.doc_id,j.source_hash;
$$;

-- Worker must revalidate document version, consent and confirmed index write before completing.
create function public.nexus_knowledge_finish(p_user uuid,p_gem text,p_doc text,p_hash text,p_token uuid,p_completed boolean)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_token is null or p_completed is null then return false; end if;
 update public.nexus_knowledge_jobs j set state=case when p_completed then 'completed' else 'blocked' end,claim_token=null,updated_at=now()
 where j.user_id=p_user and j.gem_id=p_gem and j.doc_id=p_doc and j.source_hash=p_hash
 and j.state='claimed' and j.claim_token=p_token
 and exists(select 1 from public.nexus_gem_docs d where d.id=j.doc_id and d.user_id=j.user_id and d.gem_id=j.gem_id);
 return found;
end $$;
revoke all on function public.nexus_knowledge_enqueue(uuid,text,text,text),
 public.nexus_knowledge_claim(uuid,text,uuid),public.nexus_knowledge_finish(uuid,text,text,text,uuid,boolean) from public,anon,authenticated;
grant execute on function public.nexus_knowledge_enqueue(uuid,text,text,text),
 public.nexus_knowledge_claim(uuid,text,uuid),public.nexus_knowledge_finish(uuid,text,text,text,uuid,boolean) to service_role;
