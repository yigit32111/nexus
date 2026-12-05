import test from "node:test";
import assert from "node:assert/strict";
import {verifyHostedCsp} from "../scripts/hosted-csp-acceptance-lib.mjs";
import {contentSecurityPolicy} from "../lib/core/content-security-policy.ts";
const commit="a".repeat(40);
function fixture({changed=false,reused=false,wrongHtml=false}={}){
 let builds=0,pages=0;
 return async(url,init)=>{
  assert.equal(init.redirect,"error");
  const path=new URL(url).pathname;
  if(path==="/manifest.webmanifest"){
   builds++;
   return new Response("{}",{headers:{"x-nexus-build-commit":changed&&builds>1?"b".repeat(40):commit}});
  }
  pages++;
  const nonce=Buffer.alloc(16,reused?1:pages).toString("base64");
  return new Response('<script nonce="'+(wrongHtml?"wrong":nonce)+'">fixture</script>',{headers:{"content-security-policy":contentSecurityPolicy(false,nonce),"cache-control":"private, no-store"}});
 };
}
test("hosted CSP checks exact build before and after distinct nonce-protected documents",async()=>{
 assert.deepEqual(await verifyHostedCsp({expectedCommit:commit,auth:true,fetcher:fixture()}),{commit,pages:5,auth:true,publicInfo:false,passed:true});
 await assert.rejects(verifyHostedCsp({expectedCommit:commit,fetcher:fixture({changed:true})}),/BUILD_MISMATCH/);
});
test("hosted CSP rejects repeated nonce and missing HTML agreement",async()=>{
 await assert.rejects(verifyHostedCsp({expectedCommit:commit,fetcher:fixture({reused:true})}),/CSP_POLICY_INVALID/);
 await assert.rejects(verifyHostedCsp({expectedCommit:commit,fetcher:fixture({wrongHtml:true})}),/HTML_NONCE_MISMATCH/);
 await assert.rejects(verifyHostedCsp({expectedCommit:"latest",fetcher:()=>{throw Error("must not fetch")}}),/EXPECTED_BUILD_COMMIT_REQUIRED/);
});

test("hosted CSP can include both public information documents",async()=>{
 assert.deepEqual(await verifyHostedCsp({expectedCommit:commit,auth:true,publicInfo:true,fetcher:fixture()}),{commit,pages:7,auth:true,publicInfo:true,passed:true});
});
