import "server-only";
import { OperationsRefresh } from "./OperationsRefresh";
import { createAdminClient } from "../utils/supabase/admin";
import { allowed } from "../lib/ai/byok/store";
import { priceCoverage } from "../lib/ai/byok/policy";
import { providers } from "../lib/ai/types";
import { metricStatus } from "../lib/cache/telemetry";
import { enabled } from "../lib/cache/layers";
import { routerMode } from "../lib/core/routing-window";
import { cacheAccess, parseOperations } from "../lib/core/admin-operations";
import { OperationsReport } from "./OperationsReport";

export async function AdminOperations() {
  const report = await Promise.resolve(createAdminClient().rpc("nexus_admin_operations")
    .abortSignal(AbortSignal.timeout(2500)))
    .then(({ data, error }) => error ? null : parseOperations(data))
    .catch(() => null);
  if (!report) return <section id="operations" className="n51-card" role="status">
    <h2>Operasyon raporu alınamadı</h2>
    <p>Rapor işlevini ve veritabanı bağlantısını kontrol edin.</p>
    <OperationsRefresh/>
  </section>;
  const { flags, knowledge } = report;
  const cache = cacheAccess(process.env.NEXUS_CACHE_STAGE,
    report.cache && enabled("GLOBAL_CACHE") && enabled("VERIFIED_KNOWLEDGE"), knowledge.ready);
  return <OperationsReport events={report.events} overdue={report.overdue} knowledge={knowledge}
    rates={priceCoverage(allowed(flags),process.env.NEXUS_BYOK_RATES)} metrics={metricStatus()}
    cache={cache} accepting={flags.accepting} available={allowed(flags).length} total={providers.length}
    router={routerMode()} compression={process.env.NEXUS_PROMPT_COMPRESSION_V2 === "true"} />;
}
