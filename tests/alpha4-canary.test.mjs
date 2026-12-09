import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {alpha4CanaryAccountAllowed} from "../lib/core/alpha4-canary.ts";
import {memoryAccessAllowed} from "../lib/workspace/memory-access.ts";
import {imageHistoryAccessAllowed} from "../lib/providers/image-assets.ts";
const a="80000000-0000-4000-8000-000000000001",b="80000000-0000-4000-8000-000000000002",c="80000000-0000-4000-8000-000000000003";
const env={NEXUS_ALPHA4_CANARY_ACCOUNT_IDS:a+","+b,NEXUS_DURABLE_MEMORY_ENABLED:"true",NEXUS_IMAGE_STORAGE_ENABLED:"true"};
test("canary allows only two explicitly configured verified accounts; malformed lists fail closed",()=>{
 assert.equal(alpha4CanaryAccountAllowed(env,a),true);
 assert.equal(alpha4CanaryAccountAllowed(env,b),true);
 for(const id of [c,undefined,"","anonymous"])assert.equal(alpha4CanaryAccountAllowed(env,id),false);
 for(const list of ["","*",a+","+b+","+c,a+",",a+","+a,"not-a-uuid,"+a])assert.equal(alpha4CanaryAccountAllowed({...env,NEXUS_ALPHA4_CANARY_ACCOUNT_IDS:list},a),false);
 assert.equal(alpha4CanaryAccountAllowed({},a),false);
});
test("preview accounts may access their own memory and existing image history; master flags and anonymous gate remain independent",()=>{
 assert.equal(memoryAccessAllowed(env,b,false),true);
 assert.equal(memoryAccessAllowed(env,c,false),false);
 assert.equal(memoryAccessAllowed({...env,NEXUS_DURABLE_MEMORY_ENABLED:"false"},b,false),false);
 assert.equal(imageHistoryAccessAllowed(env,b,false,false),true);
 assert.equal(imageHistoryAccessAllowed(env,b,false,true),false);
 assert.equal(imageHistoryAccessAllowed(env,c,false,false),false);
 assert.equal(imageHistoryAccessAllowed({...env,NEXUS_IMAGE_STORAGE_ENABLED:"false"},b,false,false),false);
});
test("knowledge canary sits behind verified auth; no image generation entitlement comes from test allowlist",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const route=read("app/api/gems/index/route.ts");
 assert.match(route,/is_anonymous===true/);
 assert.match(route,/NEXUS_DURABLE_KNOWLEDGE_ALL_USERS!=="true"&&!alpha4CanaryAccountAllowed\(process.env,user.id\)/);
 assert.match(read("app/api/image/generate/route.ts"),/!user\|\|!isCoreOwnerId\(user.id\)/);
 assert.doesNotMatch(read("app/api/image/generate/route.ts"),/alpha4Canary/);
});
