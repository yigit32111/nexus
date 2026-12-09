-- Disposable CI database only. Match the production chat column types.
create table public.nexus_chats (
 id text primary key,
 user_id uuid not null references auth.users(id),
 messages jsonb,
 archived boolean not null default false
);
-- Match production: the actual migration must grant only the required columns.
