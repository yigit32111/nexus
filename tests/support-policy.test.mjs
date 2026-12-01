import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseSupportCreate,parseSupportUpdate} from "../lib/core/support-policy.ts";
const id="00000000-0000-4000-8000-000000000001",valid={requestId:id,category:"bug",subject:"  Hata ",body:"  Örnek hata açıklaması. "};
test("support input is strict and normalized",()=>{
 assert.deepEqual(parseSupportCreate(valid),{requestId:id,category:"bug",subject:"Hata",body:"Örnek hata açıklaması."});
 for(const p of [{...valid,userId:id},{...valid,category:"__proto__"},{...valid,requestId:"bad"},{...valid,subject:"ab"},{...valid,body:"x".repeat(2001)}])assert.equal(parseSupportCreate(p),null);
});
test("support status only permits review or a final human response",()=>{
 assert.deepEqual(parseSupportUpdate({id,status:"in_progress",response:null}),{id,status:"in_progress",response:null});
 assert.equal(parseSupportUpdate({id,status:"resolved",response:""}),null);
 assert.equal(parseSupportUpdate({id,status:"open",response:null}),null);
 assert.equal(parseSupportUpdate({id,status:"resolved",response:"Yanıt",role:"admin"}),null);
});
test("support session ownership and server-only database grants",()=>{
 const user=readFileSync(new URL("../app/api/support/route.ts",import.meta.url),"utf8"),admin=readFileSync(new URL("../app/api/admin/support/route.ts",import.meta.url),"utf8"),sql=readFileSync(new URL("../supabase/setup/support-v2.sql",import.meta.url),"utf8");
 assert.match(user,/\.eq\("user_id",user.id\)/);
 assert.match(user,/p_user:user.id/);
 assert.match(admin,/async function admin\(\)\{return getCoreAdmin\(\)\.catch\(\(\)=>null\);\}/);
 for(const source of [user,admin]){assert.match(source,/private, no-store/);assert.match(source,/readJsonLimited/);assert.match(source,/headers.get\("origin"\)/);}
 assert.match(sql,/enable row level security/);
 assert.match(sql,/from public,anon,authenticated/);
 assert.match(sql,/pg_advisory_xact_lock/);
 assert.doesNotMatch(sql,/security definer/i);
});
