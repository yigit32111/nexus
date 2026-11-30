-- Knowledge Engine 4.1: independent, versioned passage vectors; old v3 rows remain untouched.
create extension if not exists vector with schema extensions;
create table if not exists public.nexus_gem_passage_vectors_v4 (
 doc_id text not null references public.nexus_gem_docs(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 gem_id text not null,
 passage_index integer not null check (passage_index between 0 and 119),
 content_hash text not null check (content_hash ~ '^[a-f0-9]{64}$'),
 model_id text not null check (model_id='nvidia/nemotron-3.5-embed-1b:free'),
 embedding extensions.vector(1024) not null,
 updated_at timestamptz not null default now(),
 primary key(doc_id,passage_index,model_id)
);
alter table public.nexus_gem_passage_vectors_v4 enable row level security;
revoke all on public.nexus_gem_passage_vectors_v4 from public,anon,authenticated;
grant select,insert,update,delete on public.nexus_gem_passage_vectors_v4 to service_role;
grant select (id,user_id,gem_id) on public.nexus_gem_docs to service_role;
create index if not exists nexus_gem_passage_vectors_v4_scope on public.nexus_gem_passage_vectors_v4(user_id,gem_id,content_hash);
-- Exact ranking over the bounded, current authenticated scope avoids approximate-index filtering misses.
create or replace function public.nexus_gem_passage_status_v4(p_user uuid,p_gem text,p_hashes text[])
returns table(content_hash text) language sql stable security invoker set search_path=public,extensions
as $$
 select v.content_hash from public.nexus_gem_passage_vectors_v4 v
 join public.nexus_gem_docs d on d.id=v.doc_id and d.user_id=v.user_id and d.gem_id=v.gem_id
 where v.user_id=p_user and v.gem_id=p_gem and v.model_id='nvidia/nemotron-3.5-embed-1b:free'
 and cardinality(p_hashes) between 1 and 120 and v.content_hash=any(p_hashes);
$$;
create or replace function public.nexus_match_gem_passages_v4(p_user uuid,p_gem text,p_hashes text[],p_query extensions.vector(1024),p_limit integer default 12)
returns table(doc_id text,content_hash text,similarity double precision)
language sql stable security invoker set search_path=public,extensions
as $$
 select v.doc_id,v.content_hash,1-(v.embedding <=> p_query)
 from public.nexus_gem_passage_vectors_v4 v
 join public.nexus_gem_docs d on d.id=v.doc_id and d.user_id=v.user_id and d.gem_id=v.gem_id
 where v.user_id=p_user and v.gem_id=p_gem and v.model_id='nvidia/nemotron-3.5-embed-1b:free'
 and cardinality(p_hashes) between 1 and 120 and v.content_hash=any(p_hashes)
 order by v.embedding <=> p_query, v.doc_id, v.passage_index
 limit least(12,greatest(1,coalesce(p_limit,12)));
$$;
revoke all on function public.nexus_gem_passage_status_v4(uuid,text,text[]) from public,anon,authenticated;
grant execute on function public.nexus_gem_passage_status_v4(uuid,text,text[]) to service_role;
revoke all on function public.nexus_match_gem_passages_v4(uuid,text,text[],extensions.vector,integer) from public,anon,authenticated;
grant execute on function public.nexus_match_gem_passages_v4(uuid,text,text[],extensions.vector,integer) to service_role;
