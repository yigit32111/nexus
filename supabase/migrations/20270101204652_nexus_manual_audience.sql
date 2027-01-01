set local lock_timeout = '3s';

-- Changing the audience never publishes a draft or resumes a paused policy.
alter table public.nexus_cache_policies
  add column manual_audience text not null default 'owner'
  check (manual_audience in ('owner', 'all'));

-- Both lookups by a non-owner must still see an active, shared reply.
-- Reuse the owner view's approval, expiry and emergency-stop checks.
create view public.nexus_cache_manual_shared with (security_invoker=true) as
select a.*
from public.nexus_cache_manual_active a
where exists (
  select from public.nexus_cache_policies p where p.id and p.manual_audience='all'
);
revoke all on public.nexus_cache_manual_shared from public,anon,authenticated;
grant select on public.nexus_cache_manual_shared to service_role;

notify pgrst,'reload schema';
