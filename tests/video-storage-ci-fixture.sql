-- Minimal storage schema for disposable PostgreSQL CI only.
create schema if not exists storage;
create table if not exists storage.buckets(id text primary key,name text not null,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table if not exists storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id));
alter table storage.objects enable row level security;
grant usage on schema storage to anon,authenticated,service_role;
grant select,insert on storage.objects to authenticated,anon;
create policy nexus_video_ci_broad_policy on storage.objects for all to authenticated,anon using(true) with check(true);
