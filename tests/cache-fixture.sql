alter table auth.users add column if not exists email_confirmed_at timestamptz default now(),add column if not exists created_at timestamptz default now()-interval '9 days';
