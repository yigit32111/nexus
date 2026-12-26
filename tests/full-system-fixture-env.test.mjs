import test from "node:test";
import assert from "node:assert/strict";
import {fixtureEnvironment} from "../scripts/full-system-fixture-env.mjs";
test("fixture process uses a deterministic UTF-8 Linux locale without inheriting secrets",()=>{
 const sha="a".repeat(40);
 const env=fixtureEnvironment({PATH:"/bin",LANG:"C",LC_ALL:"C",OPENROUTER_API_KEY:"not-a-real-key",SUPABASE_SECRET_KEY:"not-a-real-key",LEMON_API_KEY:"not-a-real-key",NEXT_PUBLIC_SUPABASE_URL:"https://production.example.invalid",SMOKE_URL:"https://production.example.invalid",NEXUS_TEST_BUILD_COMMIT:sha},"linux");
 assert.equal(env.LANG,"C.UTF-8");assert.equal(env.LC_ALL,"C.UTF-8");
 assert.equal(env.PATH,"/bin");assert.equal(env.SMOKE_URL,"http://127.0.0.1:3001");
 assert.equal(env.NEXT_PUBLIC_APP_URL,env.SMOKE_URL);
 assert.equal(env.NEXT_PUBLIC_SUPABASE_URL,"https://example.supabase.co");
 for(const key of ["OPENROUTER_API_KEY","SUPABASE_SECRET_KEY","LEMON_API_KEY"])assert.equal(Object.hasOwn(env,key),false);
 assert.equal(env.RENDER_GIT_COMMIT,sha);assert.equal(env.EXPECTED_BUILD_COMMIT,sha);
});
test("non-Linux fixture does not impose a POSIX locale or trust invalid build identifiers",()=>{
 const env=fixtureEnvironment({NEXUS_TEST_BUILD_COMMIT:"main",LANG:"C",NODE_OPTIONS:"fixture"},"win32");
 for(const key of ["LANG","LC_ALL","RENDER_GIT_COMMIT","EXPECTED_BUILD_COMMIT","NODE_OPTIONS"])assert.equal(Object.hasOwn(env,key),false);
});

test("only the explicit screenshot flag reaches a fixture process",()=>{
 assert.equal(fixtureEnvironment({NEXUS_UI_SCREENSHOTS:"1"},"win32").NEXUS_UI_SCREENSHOTS,"1");
 assert.equal(fixtureEnvironment({NEXUS_UI_SCREENSHOTS:"ignored"},"win32").NEXUS_UI_SCREENSHOTS,undefined);
});
