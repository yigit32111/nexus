import {chatPipelineSource} from "./chat-pipeline-source.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseChatTarget} from "../lib/chat/request-target.ts";

test("chat target keeps existing defaults and valid explicit model/project identifiers",()=>{
 assert.deepEqual(parseChatTarget({}),{ok:true,projectId:null,chatId:"",model:"auto"});
 const projectId="01234567-89ab-cdef-0123-456789abcdef";
 assert.deepEqual(parseChatTarget({projectId,chatId:"a".repeat(200),model:"  provider/model:free  "}),{ok:true,projectId,chatId:"a".repeat(180),model:"provider/model:free"});
 for(const model of ["a".repeat(181),"https://example.invalid","model?key=invalid","two words","x\ny"])assert.equal(parseChatTarget({model}).ok,false,model);
 for(const projectId of ["invalid","a".repeat(37),{},42])assert.equal(parseChatTarget({projectId}).ok,false);
});
test("routing input validation precedes planner quota and provider work",()=>{
 const route=chatPipelineSource();
 const validation=route.indexOf("const target=parseChatTarget(body)");
 assert.ok(validation>=0);
 for(const marker of ["const earlyCatalog=prefetchManualCatalog?","timed(\"ownerAccess\",()=>hasOwnerChatAccess(user.id))","prefetchManualCatalog?timed(\"catalog\"","const route=await timed(\"plannerRouting\"","const preparedAttachments=await timed"])assert.ok(route.indexOf(marker)>validation,marker);
 assert.ok(route.includes("if(!target.ok)return fail(target.error)"));
 const loader=readFileSync(new URL("../lib/chat/context-loader.ts",import.meta.url),"utf8");
 assert.ok(route.includes("loadChatContext(supabase,{"));
 assert.ok(route.includes("userId:user.id,gemId,projectId,chatId,recallEnabled"));
 assert.ok(loader.includes('eq("id",projectId).eq("user_id",userId)'));
 assert.ok(route.includes("const [wallet,gift]=await Promise.all("));
 assert.ok(route.includes('const automatic = model === "auto";'));
 assert.ok(route.includes("freeOnly: !paidChoice"));
 assert.ok(route.includes("const manualChoice = !comparison"));
 assert.ok(route.includes('requested: automatic ? "auto" : model,'));
 assert.doesNotMatch(route,/\\brequestedModel\\b/);
});
