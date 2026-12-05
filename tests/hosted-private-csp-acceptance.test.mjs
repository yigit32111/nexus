import test from "node:test";
import assert from "node:assert/strict";
import {verifyPrivateCsp} from "../scripts/hosted-private-csp-acceptance-lib.mjs";
import {contentSecurityPolicy} from "../lib/core/content-security-policy.ts";
const expectedCommit="a".repeat(40),expectedAccount="00000000-0000-4000-8000-000000000001";
function fixture({admin=false,reuse=false,wrongBuild=false,changedIdentity=false,redirect=false}={}){
 let docs=0,builds=0,identities=0;
 const calls=[];
 const session={request:async path=>{
  calls.push(path);
  if(path==="/manifest.webmanifest")return {status:200,headers:{"x-nexus-build-commit":wrongBuild&&++builds>1?"b".repeat(40):expectedCommit}};
  if(path==="/api/status")return {status:200,body:{accountId:changedIdentity&&++identities>1?"other":expectedAccount,isAdmin:admin}};
  docs++;
  const nonce=Buffer.alloc(16,reuse?1:docs).toString("base64");
  return {status:redirect?307:200,headers:{"content-security-policy":contentSecurityPolicy(false,nonce),"cache-control":"private, no-store","x-robots-tag":"noindex, nofollow"},html:'<script nonce="'+nonce+'">fixture</script>'};
 }};
 return {calls,run:()=>verifyPrivateCsp({session,expectedCommit,expectedAccount,confirmed:true})};
}
test("private dashboard acceptance checks exact account, build and fresh nonces",async()=>{
 const f=fixture();assert.equal((await f.run()).passed,true);
 assert.deepEqual(f.calls,["/manifest.webmanifest","/api/status","/dashboard","/dashboard","/api/status","/manifest.webmanifest"]);
});
test("private acceptance rejects admin identity before document reads",async()=>{
 const f=fixture({admin:true});assert.equal((await f.run()).passed,false);assert.ok(!f.calls.includes("/dashboard"));
});
test("private acceptance rejects nonce reuse, redirects and changed account or build",async()=>{
 for(const options of [{reuse:true},{redirect:true},{wrongBuild:true},{changedIdentity:true}])assert.equal((await fixture(options).run()).passed,false);
});
