create extension if not exists vector with schema extensions;
create table if not exists public.nexus_gem_vectors_v3 (
 doc_id text not null references public.nexus_gem_docs(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 gem_id text not null,
 content_hash text not null check (content_hash ~ '^[a-f0-9]{64}$'),
 model_id text not null check (model_id='nvidia/nemotron-3.5-embed-1b:free'),
 embedding extensions.vector(1024) not null,
 updated_at timestamptz not null default now(),
 primary key (doc_id,model_id)
);
alter table public.nexus_gem_vectors_v3 enable row level security;
revoke all on public.nexus_gem_vectors_v3 from public,anon,authenticated;
grant select,insert,update,delete on public.nexus_gem_vectors_v3 to service_role;
-- SECURITY INVOKER matching RPC needs only the ownership/join columns, never document content.
grant select (id, user_id, gem_id) on table public.nexus_gem_docs to service_role;
create index if not exists nexus_gem_vectors_v3_scope on public.nexus_gem_vectors_v3(user_id,gem_id);
create index if not exists nexus_gem_vectors_v3_hnsw on public.nexus_gem_vectors_v3 using hnsw (embedding extensions.vector_cosine_ops);
create or replace function public.nexus_match_gem_vectors_v3(p_user uuid,p_gem text,p_query extensions.vector(1024),p_limit integer default 8)
returns table(doc_id text,content_hash text,similarity double precision)
language sql stable security invoker set search_path=public,extensions
as $$
 select v.doc_id,v.content_hash,1-(v.embedding <=> p_query) from public.nexus_gem_vectors_v3 v
 join public.nexus_gem_docs d on d.id=v.doc_id and d.user_id=v.user_id and d.gem_id=v.gem_id
 where v.user_id=p_user and v.gem_id=p_gem and v.model_id='nvidia/nemotron-3.5-embed-1b:free'
 order by v.embedding <=> p_query limit least(12,greatest(1,coalesce(p_limit,8)));
$$;
revoke all on function public.nexus_match_gem_vectors_v3(uuid,text,extensions.vector,integer) from public,anon,authenticated;
grant execute on function public.nexus_match_gem_vectors_v3(uuid,text,extensions.vector,integer) to service_role;
