import {chatPipelineSource} from "./chat-pipeline-source.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const route=chatPipelineSource();
test("non-streamed response awaits settlement and independent parallel telemetry before returning",()=>{
 const start=route.indexOf("const payload = await response.json()");
 const body=route.slice(start);
 const parallel=body.indexOf("const [settlement]=await Promise.all([");
 const settle=body.indexOf("paidChoice?settle(reportedCost(payload?.usage))",parallel);
 const health=body.indexOf('timed("healthWrite"',parallel);
 const usage=body.indexOf('timed("usageLog"',parallel);
 const end=body.indexOf("]);",parallel);
 const response=body.indexOf("const result=NextResponse.json",end);
 assert.ok(body.indexOf("return observation.buffered(result",response)>response);
 assert.ok(start>=0&&parallel>=0&&settle>parallel&&health>settle&&usage>health&&end>usage&&response>end);
 assert.match(body,/outcome\.recordHealth\?timed/);
 assert.match(body,/cost_microusd:reportedCost\(payload\?\.usage\)/);
 assert.match(body,/settlement&&settlement!=="settled"/);
 assert.match(route,/createCompletionLedger\(/);
 assert.match(readFileSync(new URL("../lib/chat/completion-ledger.ts",import.meta.url),"utf8"),/const result=await settleKnownCost\(cost,/);
});
test("usage analytics and generation correlation are not inputs of the financial settlement",()=>{
 const core=readFileSync(new URL("../supabase/migrations/20261129000100_core_chat_reservations.sql",import.meta.url),"utf8");
 const tracked=readFileSync(new URL("../supabase/migrations/20261129000200_billing_core_reservations.sql",import.meta.url),"utf8");
 const admin=readFileSync(new URL("../utils/supabase/admin.ts",import.meta.url),"utf8");
 for(const sql of [core,tracked])assert.doesNotMatch(sql,/nexus_usage_logs|nexus_provider_generation_links/);
 assert.doesNotMatch(admin.slice(admin.indexOf("export async function writeUsageLog")),/nexus_core_chat_holds|nexus_core_daily|nexus_billing_settle|nexus_gift_pro_settle/);
});
