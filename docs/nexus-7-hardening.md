# NEXUS 7.x hardening — first integration batch

This is a candidate hardening branch, not a released 7.6 version. Keep 6.5 identity until all release gates and production verification pass.

| Phase | Implemented in this batch | Remaining verification / work |
| --- | --- | --- |
| 7.0 Security | Bounded raw webhook read, exact-byte HMAC verification, strict UTF-8 decoding; ignored source export; secret-safe environment preflight | Full endpoint authorization review; verify migration-backed event idempotency and provider URL policies |
| 7.1 Architecture | Extracted chat rate-gate and signed raw body reader into separately tested modules | Incremental chat route and frontend state decomposition, with behavior-preserving integration tests |
| 7.2 Performance | Reject throttled or malformed requests before owner-access DB lookup; bound local account state | Measure request stages, database trips, PDF CPU and real concurrency before further changes |
| 7.3 Database | CI migration filename/version audit | Read applied migration history and inventory setup/manual SQL; validate a clean disposable database before reconciliation; never replay legacy SQL blindly |
| 7.4 Cache | Bounded account-private cache capacity, LRU without TTL extension | Evaluate distributed rate limits/cache only after multiple instances are needed; design account isolation and deletion policy before migration |
| 7.5 Frontend | Lazy-load settings, Gem editor, Canvas; existing styling unchanged | Measure bundle changes and streaming re-renders |
| 7.6 Infrastructure | Core .env.example, preflight, standalone TypeScript check and migration audit in existing release CI | Deployment preflight with actual environment, clean DB migration test, full release checks |

## Evidence and cautions
- Next.js 16 uses proxy.ts; it already delegates to updateSession. Do not rename it to middleware.ts.
- The webhook already used timing-safe HMAC and a database grant RPC; this patch does not change payment rules, credit limits, or membership.
- The repository-root nexus_kodlar.txt was absent on the examined branch. Ignore future exports; do not rewrite shared Git history without a verified secret and coordinated remediation.
- The known malformed legacy migration name is explicitly warned about, not silently applied. Reconcile it with a disposable database and applied migration history.
- Process-local response caches were already TTL- and entry-bounded; embedding gate uses scalar state. There was no measured memory leak. The new rate gate rejects new accounts rather than evicting live quotas at capacity; database reservations remain authoritative.
- CI fixture credentials are placeholders. No production database, service credentials, billing settings, or user records are changed by this branch.
