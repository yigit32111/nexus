import test from "node:test";
import assert from "node:assert/strict";
import {stageLaunchEnvironment,stageOrigin} from "../scripts/full-system-stage-launch-env.mjs";
const base={
 NEXUS_TEST_ISOLATED_ONLY:"yes",NEXUS_TEST_ACCOUNT_A:"00000000-0000-4000-8000-000000000001",NEXUS_TEST_ACCOUNT_B:"00000000-0000-4000-8000-000000000002",NEXUS_TEST_BUILD_COMMIT:"a".repeat(40),
 NEXUS_TEST_STAGE_PROJECT_REF:"a".repeat(20),NEXUS_TEST_STAGE_PUBLISHABLE_KEY:"sb_publishable_fixture_only_12345",NEXUS_TEST_STAGE_SECRET_KEY:"sb_secret_fixture_only_12345",
};
test("staging refuses production project or arbitrary target",()=>{
 for(const ref of ["dwefcxezgdhbuvuvxjjj","wjipudmyijqjpfmqztty","https://example.com","localhost","example",""]){
  assert.throws(()=>stageLaunchEnvironment({...base,NEXUS_TEST_STAGE_PROJECT_REF:ref},"linux"));
 }
 assert.throws(()=>stageLaunchEnvironment({...base,NEXUS_TEST_STAGE_PUBLISHABLE_KEY:base.NEXUS_TEST_STAGE_SECRET_KEY},"linux"));
});
test("staging child uses only explicitly designated keys and local site",()=>{
 const {app,client}=stageLaunchEnvironment({...base,NEXT_PUBLIC_SUPABASE_URL:"https://production.invalid",SUPABASE_SECRET_KEY:"production-secret",OPENROUTER_API_KEY:"production-provider",LEMON_API_KEY:"production-payment",TAVILY_API_KEY:"paid-search",NEXUS_ADMIN_USER_ID:base.NEXUS_TEST_ACCOUNT_A,NEXUS_IMAGE_STORAGE_ENABLED:"true",NEXUS_DURABLE_MEMORY_ALL_USERS:"true"},"linux");
 assert.equal(app.NEXT_PUBLIC_SUPABASE_URL,"https://"+"a".repeat(20)+".supabase.co");
 assert.equal(app.SUPABASE_SECRET_KEY,base.NEXUS_TEST_STAGE_SECRET_KEY);
 assert.equal(app.NEXT_PUBLIC_APP_URL,stageOrigin);
 assert.equal(app.NEXUS_IMAGE_STORAGE_ENABLED,"false");
 assert.equal(app.NEXUS_EXPLICIT_FREE_CATALOG_ONLY,"true");
 assert.equal(Object.hasOwn(client,"NEXUS_EXPLICIT_FREE_CATALOG_ONLY"),false);
 assert.equal(app.NEXUS_DURABLE_MEMORY_ALL_USERS,"false");
 assert.equal(app.NEXUS_ALPHA4_CANARY_ACCOUNT_IDS,base.NEXUS_TEST_ACCOUNT_A+","+base.NEXUS_TEST_ACCOUNT_B);
 for(const name of ["LEMON_API_KEY","TAVILY_API_KEY","OPENROUTER_API_KEY","NEXUS_ADMIN_USER_ID"])assert.equal(Object.hasOwn(app,name),false);
 for(const name of ["SUPABASE_SECRET_KEY","OPENROUTER_API_KEY","NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"])assert.equal(Object.hasOwn(client,name),false);
});
test("real provider is opt-in and requires a dedicated staging key",()=>{
 const opt={...base,NEXUS_TEST_STAGE_MODE:"provider",NEXUS_TEST_FREE_PROVIDER:"yes"};
 assert.throws(()=>stageLaunchEnvironment(opt,"linux"));
 const key="sk-or-v1-fixture_only_1234567890";
 const {app,client}=stageLaunchEnvironment({...opt,NEXUS_TEST_STAGE_OPENROUTER_KEY:key},"linux");
 assert.equal(app.OPENROUTER_API_KEY,key);
 assert.equal(app.NEXUS_DURABLE_MEMORY_ENABLED,"false");
 assert.equal(client.NEXUS_TEST_STAGE_MODE,"provider");
 assert.equal(Object.hasOwn(client,"OPENROUTER_API_KEY"),false);
});
