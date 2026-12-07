-- Read-only review; apply in isolation first. No automatic recovery or credit adjustment.
begin;
create function public.nexus_video_reconciliation_summary()
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object(
  'stale_submission',count(*) filter(where j.state='submitting' and j.updated_at<=statement_timestamp()-interval '5 minutes'),
  'unknown_submission',count(*) filter(where j.state='unknown'),
  'expired_lease',count(*) filter(where l.lease_token is not null and l.lease_until<=statement_timestamp()),
  'stopped_unsettled',count(*) filter(where l.stopped and (h.actual is null or c.actual is null)),
  'terminal_unsettled',count(*) filter(where j.state in ('completed','failed','cancelled','expired') and j.updated_at<=statement_timestamp()-interval '10 minutes' and (h.actual is null or c.actual is null)),
  'archive_incomplete',count(*) filter(where a.asset_id is not null and (s.id is null or s.state<>'stored')),
  'ledger_mismatch',count(*) filter(where k.hold_id is null or h.id is null or c.id is null or h.user_id is distinct from j.user_id or c.user_id is distinct from j.user_id or h.amount is distinct from k.reserved_microusd or c.amount is distinct from k.reserved_microusd or h.actual is distinct from c.actual or h.actual<0 or h.actual>k.reserved_microusd)
 )
 from public.nexus_video_jobs j
 left join public.nexus_video_credit_links k on k.user_id=j.user_id and k.request_id=j.request_id
 left join public.nexus_billing_holds h on h.id=k.hold_id
 left join public.nexus_core_chat_holds c on c.id=k.hold_id
 left join public.nexus_video_poll_leases l on l.user_id=j.user_id and l.request_id=j.request_id
 left join public.nexus_video_archive_claims a on a.user_id=j.user_id and a.request_id=j.request_id
 left join public.nexus_video_storage_assets s on s.id=a.asset_id and s.user_id=j.user_id
$$;
revoke all on function public.nexus_video_reconciliation_summary() from public,anon,authenticated;
grant execute on function public.nexus_video_reconciliation_summary() to service_role;
commit;
