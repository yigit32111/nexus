-- Isolated CI fixture: no production documents or account information.
create table public.nexus_gem_docs(
 id text primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 gem_id text not null,
 content text not null
);
alter table public.nexus_gem_docs enable row level security;
