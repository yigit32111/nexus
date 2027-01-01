import {processHealth} from "../scripts/service-health.mjs";
import assert from "node:assert/strict";
import {verifyHostedCsp} from "../scripts/hosted-csp-acceptance-lib.mjs";
const base=process.env.SMOKE_URL||"http://127.0.0.1:3000";
const local = !process.env.SMOKE_URL || new URL(base).hostname === "127.0.0.1";
if (local) {
 // A freshly spawned local process may not yet have bound its socket.
 for (let i=0; i<40; i++) {
  const r = await fetch(base+"/healthz",{signal:AbortSignal.timeout(1000),redirect:"error"}).catch(()=>null);
  await r?.body?.cancel();
  if (r?.ok) break;
  await new Promise(resolve=>setTimeout(resolve,500));
 }
}
const health = await processHealth(base);
assert.equal(health.healthy,true);
assert.match(health.headers.get("cache-control")??"",/no-store/);
assert.equal(health.headers.has("set-cookie"),false);
console.log("OK process health", health.elapsedMs, "ms");
if (local) {
 // Anonymous entry must not remove private redirects or reuse a public nonce.
 const guest = await fetch(base+"/login",{redirect:"manual"});
 const withCookie = await fetch(base+"/login",{headers:{cookie:"interface_lang=en"},redirect:"manual"});
 for (const doc of [guest,withCookie]) {
  assert.equal(doc.status,200);
  assert.match(doc.headers.get("content-security-policy")??"",/script-src 'self' 'nonce-/);
  assert.match(doc.headers.get("cache-control")??"",/no-store/);
  assert.match(doc.headers.get("x-robots-tag")??"",/noindex/);
  await doc.body?.cancel();
 }
 assert.notEqual(guest.headers.get("content-security-policy"),withCookie.headers.get("content-security-policy"));
 const privatePage=await fetch(base+"/admin",{redirect:"manual"});
 assert.ok([302,303,307,308].includes(privatePage.status));
 assert.equal(new URL(privatePage.headers.get("location"),base).pathname,"/login");
 await privatePage.body?.cancel();
 const worker = await fetch(base+"/nexus-code-worker.js", { redirect: "manual" });
 assert.equal(worker.status,200);
 assert.match(worker.headers.get("content-type")??"",/javascript/);
 const policy = worker.headers.get("content-security-policy")??"";
 assert.match(policy,/script-src 'wasm-unsafe-eval'/);
 assert.match(policy,/connect-src 'none'/);
 assert.match(policy,/worker-src 'none'/);
 await worker.arrayBuffer();
 assert.doesNotMatch((await fetch(base+"/login")).headers.get("content-security-policy")??"",/wasm-unsafe-eval/);
 console.log("OK isolated Code Lab worker policy");
}
const expectedBuildCommit=process.env.EXPECTED_BUILD_COMMIT;
for(const path of ["/login","/manifest.webmanifest","/icon.svg"]){
 const r=await fetch(base+path,{redirect:"manual"});
 assert.equal(r.status,200,path);
 assert.equal(r.headers.get("x-content-type-options"),"nosniff",path);
 if(expectedBuildCommit){
  assert.equal(r.headers.get("x-nexus-build-commit"),path==="/manifest.webmanifest"?expectedBuildCommit:null,path);
 }
 console.log("OK public",path);
}
// Production may still serve the previous release while this candidate is tested.
const root=await fetch(base+"/",{redirect:"manual"});
const live=new URL(base).hostname==="nexus-ifn5.onrender.com";
if(live&&[302,303,307,308].includes(root.status)){assert.equal(new URL(root.headers.get("location"),base).pathname,"/login");console.log("OK previous production root login");}
else {assert.equal(root.status,200,"public landing root");assert.match(await root.text(),live&&!expectedBuildCommit?/Öğrenmeden inovasyona|Fikirlerinden fazlasını/:/Öğrenmeden inovasyona/);const welcome=await fetch(base+"/welcome");assert.equal(welcome.status,200);assert.match(await welcome.text(),/NEXUS AI/);console.log("OK public landing");}
if(!live){
 const nonces=[];
 for(const path of ["/","/welcome","/login","/reset-password","/plans","/help","/"]){
  const response=await fetch(base+path,{headers:{"x-nonce":"caller-nonce","content-security-policy":"script-src 'unsafe-inline'"}});
  assert.equal(response.status,200,path);
  const policy=response.headers.get("content-security-policy")??"";
  const directive=policy.split(";").map(v=>v.trim()).filter(v=>v.startsWith("script-src "));
  assert.equal(directive.length,1,path);
  const nonce=directive[0].match(/'nonce-([A-Za-z0-9+/]{22}==)'/)?.[1];
  assert.ok(nonce,path);
  assert.doesNotMatch(directive[0],/unsafe-inline|unsafe-eval|data:|https:/);
  assert.match(policy,/object-src 'none'/);
  assert.match(response.headers.get("cache-control")??"",/no-store/);
  const html=await response.text();
  const inline=[...html.matchAll(/<script\b([^>]*)>/gi)].filter(m=>!/\bsrc\s*=/.test(m[1]));
  assert.ok(inline.length>0,path);
  for(const m of inline)assert.ok(m[1].includes('nonce="'+nonce+'"'),path+" missing matching nonce");
  if(path==="/login"||path==="/reset-password")assert.match(response.headers.get("x-robots-tag")??"",/noindex/);
  if(path==="/plans"||path==="/help")assert.doesNotMatch(response.headers.get("x-robots-tag")??"",/noindex/);
  nonces.push(nonce);
 }
 assert.equal(new Set(nonces).size,nonces.length);
 console.log("OK public and auth CSP response and inline-script nonce integrity");
 const missingShare=await fetch(base+"/share/not-a-share",{redirect:"manual"});
 assert.ok([200,404].includes(missingShare.status));
 assert.match(missingShare.headers.get("content-security-policy")??"",/script-src 'self' 'nonce-/);
 assert.match(missingShare.headers.get("cache-control")??"",/no-store/);
 assert.equal(missingShare.headers.get("referrer-policy"),"no-referrer");
 assert.match(missingShare.headers.get("x-robots-tag")??"",/noindex/);
 await missingShare.arrayBuffer();
 console.log("OK invalid share identifier response security headers");
 // Use the same acceptance implementation against the locally built candidate.
 // Never redirect the hosted CLI or forward credentials to another origin.
 if(expectedBuildCommit&&new URL(base).hostname==="127.0.0.1"){
  const result=await verifyHostedCsp({expectedCommit:expectedBuildCommit,auth:true,publicInfo:true,shared:true,fetcher:(url,init)=>{
   const source=new URL(url);
   assert.equal(source.origin,"https://nexus-ifn5.onrender.com");
   return fetch(new URL(source.pathname,new URL(base).origin),init);
  }});
  assert.deepEqual(result,{commit:expectedBuildCommit,pages:8,auth:true,publicInfo:true,shared:true,passed:true});
  console.log("OK exact-build document acceptance against local production server");
 }
}
for(const path of ["/workspace","/admin",...(live?[]:["/dashboard","/admin/support","/admin/floorplan","/studio/images"])]){const r=await fetch(base+path,{redirect:"manual"});assert.ok([302,303,307,308,401,404].includes(r.status),path+" returned "+r.status);console.log("OK protected",path)}
for(const path of ["/api/chat","/api/artifacts","/api/research","/api/share","/api/gems/docs",...(!live||expectedBuildCommit?["/api/workspace/pdf"]:[])]){const r=await fetch(base+path,{method:"POST",headers:{"Content-Type":"application/json"},body:"{}",redirect:"manual"});assert.equal(r.status,401,path);console.log("OK unauthorized API",path)}
for(const path of ["/api/status","/api/models","/api/gems/docs"]){const r=await fetch(base+path,{method:path.endsWith("/docs")?"DELETE":"GET",redirect:"manual"});assert.equal(r.status,401,path);if(!live&&(path==="/api/status"||path==="/api/models")){assert.equal(r.headers.get("cache-control"),"private, no-store");assert.equal(r.headers.get("cross-origin-resource-policy"),"same-origin");}console.log("OK unauthorized API",path)}

for (const [path, body] of [
  ["/api/chat", { comparison: true, excludeModel: "example/free", model: "auto", messages: [{ role: "user", content: "Örnek" }] }],
  ["/api/research", { query: "Örnek", scope: "academic" }],
]) {
  const response = await fetch(base + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    redirect: "manual",
  });
  assert.equal(response.status, 401, path);
  console.log("OK 4.0 authenticated-only operation", path);
}

// The currently deployed 4.0 still has the authenticated endpoint; local 5.0 must be inert.
const retired=await fetch(base+"/api/image",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}",redirect:"manual"});
if(new URL(base).hostname==="nexus-ifn5.onrender.com"&&retired.status===401){console.log("OK legacy live 4.0 image endpoint requires auth");}
else {assert.equal(retired.status,410);assert.equal((await retired.json()).code,"IMAGE_GENERATION_REMOVED");console.log("OK retired image endpoint");}

 // Candidate-only checks: live smoke may target an older production version before merge.
 if(new URL(base).hostname!=="nexus-ifn5.onrender.com"){
  const post=(path,body,headers={})=>fetch(base+path,{method:"POST",headers:{"Content-Type":"application/json",...headers},body:JSON.stringify(body),redirect:"manual"});
  assert.equal((await post("/api/admin/vector-benchmark",{action:"run_fixed_benchmark",publish:true})).status,401);
  assert.equal((await fetch(base+"/api/admin/model-benchmark",{redirect:"manual"})).status,401);
  assert.equal((await fetch(base+"/api/admin/commercial-readiness",{redirect:"manual"})).status,401);
  assert.equal((await fetch(base+"/api/admin/reconciliation-preview",{method:"POST",redirect:"manual"})).status,401);
  assert.equal((await fetch(base+"/api/admin/correlation-canary",{method:"POST",redirect:"manual"})).status,401);
  for(const path of ["/api/support","/api/admin/support"]){assert.equal((await fetch(base+path,{redirect:"manual"})).status,401);assert.equal((await post(path,{})).status,401);}
  const help=await fetch(base+"/help",{redirect:"manual"});assert.equal(help.status,200);assert.match(await help.text(),/Yardım merkezi/);
  assert.equal((await fetch(base+"/api/admin/haiku-benchmark",{redirect:"manual"})).status,401);
  assert.equal((await post("/api/admin/haiku-benchmark",{action:"open"})).status,401);
  assert.equal((await post("/api/admin/haiku-benchmark",{action:"preflight"})).status,401);
  assert.equal((await post("/api/admin/haiku-benchmark",{action:"run",caseId:"math-1"})).status,401);
  assert.equal((await post("/api/admin/model-benchmark",{model:"auto",caseId:"math-1"})).status,401);
  const call=await post("/api/mcp",{jsonrpc:"2.0",id:1,method:"tools/call",params:{name:"run_diagnostics",arguments:{}}});
  assert.equal(call.status,200);
  const report=JSON.parse((await call.json()).result.content[0].text);
  assert.equal(report.mode,"synthetic_fixture");assert.equal(report.passed,report.total);assert.equal(report.liveProviderTested,false);
  assert.equal((await post("/api/mcp",{jsonrpc:"2.0",id:1,method:"tools/list"},{Origin:"https://untrusted.invalid"})).status,403);
  assert.equal((await fetch(base+"/api/mcp")).status,405);
  console.log("OK public read-only MCP and owner-only live benchmark");
 }

if(new URL(base).hostname!=="nexus-ifn5.onrender.com"){
 assert.equal((await fetch(base+"/api/developer-mcp",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({jsonrpc:"2.0",id:1,method:"tools/list"})})).status,404);
 assert.equal((await fetch(base+"/.well-known/oauth-protected-resource/api/developer-mcp",{redirect:"manual"})).status,404);
 assert.equal((await fetch(base+"/api/admin/developer-access",{redirect:"manual"})).status,401);
 assert.equal((await fetch(base+"/api/admin/developer-access",{method:"POST",headers:{"Content-Type":"application/json"},body:'{"enabled":true}'})).status,401);
 assert.equal((await fetch(base+"/.well-known/oauth-authorization-server",{redirect:"manual"})).status,404);
 console.log("OK developer access disabled without OAuth and owner session");
}


 // Alpha 4 routes must fail closed without a verified account, irrespective of rollout state.
 // Only synthetic identifiers and no credentials are sent; no user record or provider call is expected.
 const alpha4Headers={"Content-Type":"application/json",Origin:new URL(base).origin};
 const fixtureId="00000000-0000-4000-8000-000000000001";
 const alpha4Checks=[
  {path:"/api/memory",method:"GET",allowed:{401:"unauthorized",503:"disabled"},headers:{"X-Nexus-Memory-Account":fixtureId}},
  {path:"/api/memory",method:"POST",allowed:{401:"unauthorized",503:"disabled"},headers:{"X-Nexus-Memory-Account":fixtureId},body:{revision:0,records:[]}},
  {path:"/api/gems/index",method:"POST",allowed:{401:"unauthorized",403:"invalid_origin",503:"disabled"},headers:{"X-Nexus-Knowledge-Account":fixtureId},body:{gemId:"synthetic-smoke"}},
  {path:"/api/image/assets/"+fixtureId,method:"GET",allowed:{404:null},headers:{}}
 ];
 for(const check of alpha4Checks){
  const response=await fetch(base+check.path,{method:check.method,headers:{...alpha4Headers,...check.headers},body:check.body===undefined?undefined:JSON.stringify(check.body),redirect:"manual",signal:AbortSignal.timeout(10000)});
  assert.ok(Object.hasOwn(check.allowed,response.status),check.method+" "+check.path+" returned "+response.status);
  assert.match(response.headers.get("cache-control")??"",/\bno-store\b/i,check.path);
  assert.equal(response.headers.get("x-content-type-options"),"nosniff",check.path);
  assert.equal(response.headers.get("cross-origin-resource-policy"),"same-origin",check.path);
  const expected=check.allowed[response.status];
  if(expected===null)assert.equal((await response.arrayBuffer()).byteLength,0,check.path);
  else assert.deepEqual(await response.json(),{error:expected},check.path);
  console.log("OK Alpha 4 anonymous denial",check.method,check.path,response.status);
 }

// Candidate native icons must resolve anonymously, never redirect to sign-in.
if(!live){
 for(const [path,size] of [["/nexus-app-192-v2.png",192],["/nexus-app-512-v2.png",512],["/nexus-apple-180-v2.png",180]]){
  const r=await fetch(base+path,{redirect:"manual"});
  assert.equal(r.status,200,path);
  assert.match(r.headers.get("content-type")||"",/^image\/png/);
  const png=Buffer.from(await r.arrayBuffer());
  assert.equal(png.readUInt32BE(16),size);assert.equal(png.readUInt32BE(20),size);
 }
 console.log("OK anonymous desktop and Apple install icons");
}
