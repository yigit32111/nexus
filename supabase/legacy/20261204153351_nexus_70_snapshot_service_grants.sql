-- Supabase default grants can leave privileges beyond the snapshot RPCs' needs.
begin;
set local lock_timeout = '2s';
set local statement_timeout = '8s';
revoke all privileges on table public.nexus_memory_snapshots, public.nexus_canvas_snapshots from service_role;
grant select, insert, update on table public.nexus_memory_snapshots, public.nexus_canvas_snapshots to service_role;
commit;
