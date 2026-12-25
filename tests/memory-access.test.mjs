import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {memoryAccessAllowed,matchesMemoryAccount} from "../lib/workspace/memory-access.ts";
const a="80000000-0000-4000-8000-000000000001",b="80000000-0000-4000-8000-000000000002";
const preview={NEXUS_DURABLE_MEMORY_ENABLED:"true"},all={...preview,NEXUS_DURABLE_MEMORY_ALL_USERS:"true"};
test("public rollout is independently gated and never enables anonymous access",()=>{
 assert.equal(memoryAccessAllowed({},a,true),false);
 assert.equal(memoryAccessAllowed(preview,a,true),true);
 assert.equal(memoryAccessAllowed(preview,b,false),false);
 assert.equal(memoryAccessAllowed(all,b,false),true);
 for(const id of [null,undefined,"", "anonymous"])assert.equal(memoryAccessAllowed(all,id,false),false);
 assert.equal(memoryAccessAllowed({NEXUS_DURABLE_MEMORY_ALL_USERS:"true"},a,true),false);
});
test("expected account cannot select a different user's snapshot",()=>{
 assert.equal(matchesMemoryAccount(a,a),true);
 for(const id of [b,null,undefined,{},[a]])assert.equal(matchesMemoryAccount(a,id),false);
});
test("routes derive scope from verified account and never from caller-supplied identifier",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const memory=read("app/api/memory/route.ts"),http=read("lib/workspace/memory-http.ts"),chat=read("lib/chat/server/context.ts"),page=read("app/ChatWorkspace.tsx");
 assert.match(http,/matchesMemoryAccount\(user.id,req.headers.get\("X-Nexus-Memory-Account"\)\)/);
 assert.equal((http.match(/await authorize\(req\)/g)||[]).length,2);
 assert.match(memory,/\.eq\("user_id",user.id\)/);
 assert.match(memory,/p_user:user.id,p_expected:snapshot.revision/);
 assert.match(chat,/matchesMemoryAccount\(user.id,preferences.cloudMemoryAccountId\)/);
 assert.match(read("lib/chat/chat-request.ts"),/cloudMemoryAccountId: userId/);
 assert.match(page,/showSettings && !loading && prefsLoaded && userId/);
 assert.match(read("app/api/admin/memory-readiness/route.ts"),/!user\|\|!isCoreOwnerId\(user.id\)/);
});
