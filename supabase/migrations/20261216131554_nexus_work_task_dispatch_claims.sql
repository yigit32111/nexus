set lock_timeout = '5s';
-- Additive migration: apply to a reviewed staging database before deploying
-- the stage-claim route. Existing work jobs remain legacy/uncertain.
-- Drain old application instances before enabling the new route. On rollback,
-- drain workers and mark remaining running jobs interrupted before allowing
-- an older writer; never resume a legacy or uncertain dispatch automatically.
alter table public.nexus_work_jobs
 add column if not exists dispatch_phase text not null default 'legacy'
   check (dispatch_phase in ('legacy','ready','dispatching')),
 add column if not exists dispatch_cursor integer
   check (dispatch_cursor between 0 and 4);

-- Existing table RLS and service-role-only access remain unchanged.
