import "server-only";
import { createClient } from "@supabase/supabase-js";

export function createAdminClient(fetcher?:typeof fetch) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase server credentials are missing");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }, ...(fetcher?{global:{fetch:fetcher}}:{}) });
}

// Only call from authenticated server routes with verified user IDs.
// Usage analytics are not a financial ledger.
export async function writeUsageLog(row: {
  id?:string; user_id: string; model: string; provider: string; feature: string;
  prompt_tokens: number; completion_tokens: number; cost_microusd?:number; provider_generation_id?:string;
}) {
  try {
    const table=createAdminClient().from("nexus_usage_logs");
    // A server-generated operation ID makes repeated log writes harmless; no balance mutation.
    const {error}=await (row.id?table.upsert(row,{onConflict:"id",ignoreDuplicates:true}):table.insert(row)).abortSignal(AbortSignal.timeout(2500));
    if (error) console.error("NEXUS USAGE LOG ERROR", error.code);
  } catch {
    console.error("NEXUS USAGE LOG ERROR: server credentials or connection unavailable");
  }
}
