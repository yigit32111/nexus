import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {allowCloudRecall,recallCloudMemory} from "../lib/workspace/cloud-memory-recall.ts";
const scope={selected:true,off:false,greeting:false,project:false,gem:false,attachments:false,research:false,live:false,comparison:false};
const row=(id,text,approved=true)=>({id,text,category:"Profil",approved,createdAt:1});
test("cloud recall requires explicit consent and ordinary personal chat",()=>{
 assert.equal(allowCloudRecall(scope),true);
 assert.equal(allowCloudRecall({...scope,selected:false}),false);
 for(const key of ["off","greeting","project","gem","attachments","research","live","comparison"])assert.equal(allowCloudRecall({...scope,[key]:true}),false,key);
});
test("cloud recall uses only relevant approved non-conflicting records",()=>{
 const snapshot={revision:1,records:[row("a","Adım Deniz"),row("b","29 yaşındayım",false),row("c","Tenis sporu yapıyorum")]};
 assert.match(recallCloudMemory(snapshot,"Adım ne?"),/Adım Deniz/);
 assert.equal(recallCloudMemory(snapshot,"Yaşım kaç?"),"");
 assert.equal(recallCloudMemory(snapshot,"Fotosentez nedir?"),"");
 assert.equal(recallCloudMemory({revision:2,records:[row("a","Adım Deniz"),row("b","Adım Ece")]},"Adım ne?"),"");
});
test("empty or unavailable snapshots never restore old data",()=>{
 for(const snapshot of [null,undefined,{revision:0,records:[]},{revision:2,records:[]},{revision:2,records:[{id:"bad"}]}])assert.equal(recallCloudMemory(snapshot,"Adım ne?"),"");
});
test("chat uses verified account and excludes alternate recall when cloud selected",()=>{
 const src=readFileSync(new URL("../lib/chat/server/context.ts",import.meta.url),"utf8");
 assert.match(src,/cloudSelected=preferences.cloudMemory===true/);
 assert.match(src,/!cloudSelected&&!greeting&&preferences.memoryMode/);
 assert.match(src,/!cloudSelected && !greeting/);
 assert.match(src,/!cloudSelected&&!greeting&&!projectId&&!gemId/);
 assert.match(src,/timed\("memoryRead",\(\)=>cloudRecall/);
 assert.match(readFileSync(new URL("../lib/chat/memory-service.ts",import.meta.url),"utf8"),/nexus_memory_snapshots"\)\.select\("revision,records"\)\.eq\("user_id",user.id\)/);
 assert.match(src,/user.is_anonymous!==true&&memoryAccessAllowed\(process.env,user.id,isCoreOwnerId\(user.id\)\)&&matchesMemoryAccount\(user.id,preferences.cloudMemoryAccountId\)/);
});
