-- Isolated CI fixture: no production documents or account information.
create table public.nexus_gem_docs(
 id text primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 gem_id text not null,
 content text not null
);
alter table public.nexus_gem_docs enable row level security;

-- Only fixture column types needed to verify the atomic writer. The production
-- table uses pgvector's vector(1024), not text; vector parsing is covered in TS.
create table if not exists public.nexus_user_settings(
 user_id uuid primary key references auth.users(id) on delete cascade,prefs jsonb not null
);
alter table public.nexus_user_settings enable row level security;
create table public.nexus_gem_passage_vectors_v4(
 doc_id text not null references public.nexus_gem_docs(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 gem_id text not null,
 passage_index integer not null check(passage_index between 0 and 119),
 content_hash text not null check(content_hash ~ '^[a-f0-9]{64}$'),
 model_id text not null check(model_id='nvidia/nemotron-3.5-embed-1b:free'),
 embedding text not null,
 updated_at timestamptz not null,
 primary key(doc_id,passage_index,model_id)
);
alter table public.nexus_gem_passage_vectors_v4 enable row level security;
grant select,insert,update,delete on public.nexus_gem_passage_vectors_v4 to service_role;
