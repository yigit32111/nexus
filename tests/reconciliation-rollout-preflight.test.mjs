import test from "node:test";
import assert from "node:assert/strict";
import {inspectCoreEnv} from "../scripts/check-env.mjs";
const base={NEXT_PUBLIC_SUPABASE_URL:"https://example.supabase.co",NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"fixture-public"};
const valid={...base,NEXUS_RECONCILIATION_PREVIEW_ENABLED:"true",NEXUS_PROVIDER_GENERATION_LOG_ENABLED:"true",SUPABASE_SECRET_KEY:"fixture-server",OPENROUTER_API_KEY:"fixture-provider",AI_BASE_URL:"https://openrouter.ai/api/v1",NEXUS_ADMIN_USER_ID:"10000000-0000-4000-8000-000000000001"};
test("preview is disabled by default and strict about rollout flags",()=>{
 assert.deepEqual(inspectCoreEnv(base),[]);
 assert.ok(inspectCoreEnv({...base,NEXUS_RECONCILIATION_PREVIEW_ENABLED:"yes"}).some(s=>s.includes("must be true or false")));
 assert.deepEqual(inspectCoreEnv({...valid,NEXUS_RECONCILIATION_PREVIEW_ENABLED:"false",NEXUS_PROVIDER_GENERATION_LOG_ENABLED:"false",OPENROUTER_API_KEY:"",SUPABASE_SECRET_KEY:"",NEXUS_ADMIN_USER_ID:""}),[]);
});
test("preview requires server credentials, logging, official provider and verified owner configuration",()=>{
 assert.deepEqual(inspectCoreEnv(valid),[]);
 for(const patch of [{NEXUS_PROVIDER_GENERATION_LOG_ENABLED:"false"},{SUPABASE_SECRET_KEY:""},{OPENROUTER_API_KEY:""},{AI_BASE_URL:"https://example.com"},{NEXUS_ADMIN_USER_ID:"not-a-uuid"}]){
  const issues=inspectCoreEnv({...valid,...patch});
  assert.ok(issues.some(s=>s.includes("NEXUS_RECONCILIATION_PREVIEW_ENABLED")));
  assert.ok(issues.every(s=>!s.includes("fixture-provider")&&!s.includes("fixture-server")));
 }
});

test("owner-only correlation canary needs valid owner and database credentials, not global rollout",()=>{
 const canary={...base,NEXUS_PROVIDER_GENERATION_OWNER_CANARY_ENABLED:"true",NEXUS_ADMIN_USER_ID:"10000000-0000-4000-8000-000000000001",SUPABASE_SECRET_KEY:"fixture-server"};
 assert.deepEqual(inspectCoreEnv(canary),[]);
 for(const patch of [{NEXUS_ADMIN_USER_ID:""},{SUPABASE_SECRET_KEY:""},{NEXUS_PROVIDER_GENERATION_OWNER_CANARY_ENABLED:"yes"}])assert.ok(inspectCoreEnv({...canary,...patch}).some(s=>s.includes("NEXUS_PROVIDER_GENERATION_OWNER_CANARY_ENABLED")));
});
