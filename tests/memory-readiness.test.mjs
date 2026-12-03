import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runMemoryReadiness} from "../lib/workspace/memory-readiness.ts";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("readiness requires both checks and fails closed",async()=>{
 assert.deepEqual(await runMemoryReadiness({emptyRead:async()=>true,invalidWriteRejected:async()=>true}),{table:true,routine:true,passed:true});
 assert.deepEqual(await runMemoryReadiness({emptyRead:async()=>{throw Error("network")},invalidWriteRejected:async()=>true}),{table:false,routine:true,passed:false});
 assert.deepEqual(await runMemoryReadiness({emptyRead:async()=>true,invalidWriteRejected:async()=>false}),{table:true,routine:false,passed:false});
});
test("owner readiness reads zero rows and sends only rejected RPC arguments",()=>{
 const route=read("app/api/admin/memory-readiness/route.ts");
 assert.match(route,/!user\|\|!isCoreOwnerId\(user.id\)/);
 assert.match(route,/\.select\("revision"\)\.limit\(0\)/);
 assert.match(route,/p_user:null,p_expected:-1,p_records:\[\]/);
 assert.doesNotMatch(route,/\.insert\(|\.update\(|\.delete\(/);
 assert.match(route,/private, no-store/);
});
test("memory preview rollout requires verified account policy for both methods",()=>{
 const route=read("app/api/memory/route.ts");
 const http=read("lib/workspace/memory-http.ts");
 assert.match(http,/if\(!memoryAccessAllowed\(env,user.id,isOwner\(user.id\)\)\)/);
 assert.equal(http.match(/await authorize\(req\)/g)?.length,2);
 assert.equal(route.match(/auth.getUser\(\)/g)?.length,1);
 assert.match(read("app/admin/page.tsx"),/isCoreOwnerId\(admin.id\)&&<MemoryReadiness\/>/);
});
