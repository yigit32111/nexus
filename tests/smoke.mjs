import assert from "node:assert/strict";
const base=process.env.SMOKE_URL||"http://127.0.0.1:3000";
async function wait(){for(let i=0;i<40;i++){try{const r=await fetch(base+"/login",{signal:AbortSignal.timeout(1000)});if(r.ok)return}catch{}await new Promise(r=>setTimeout(r,500))}throw Error("server not ready")}
await wait();
if (!process.env.SMOKE_URL || new URL(base).hostname === "127.0.0.1") {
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
for(const path of ["/login","/manifest.webmanifest","/icon.svg"]){const r=await fetch(base+path,{redirect:"manual"});assert.equal(r.status,200,path);assert.equal(r.headers.get("x-content-type-options"),"nosniff",path);console.log("OK public",path)}
// Production may still serve the previous release while this candidate is tested.
const root=await fetch(base+"/",{redirect:"manual"});
const live=new URL(base).hostname==="nexus-ifn5.onrender.com";
if(live&&[302,303,307,308].includes(root.status)){assert.equal(new URL(root.headers.get("location"),base).pathname,"/login");console.log("OK previous production root login");}
else {assert.equal(root.status,200,"public landing root");assert.match(await root.text(),/Fikirlerinden fazlasını/);const welcome=await fetch(base+"/welcome");assert.equal(welcome.status,200);assert.match(await welcome.text(),/NEXUS AI/);console.log("OK public landing");}
for(const path of ["/workspace","/admin",...(live?[]:["/dashboard","/admin/support"])]){const r=await fetch(base+path,{redirect:"manual"});assert.ok([302,303,307,308,401,404].includes(r.status),path+" returned "+r.status);console.log("OK protected",path)}
for(const path of ["/api/chat","/api/artifacts","/api/research","/api/share","/api/gems/docs"]){const r=await fetch(base+path,{method:"POST",headers:{"Content-Type":"application/json"},body:"{}",redirect:"manual"});assert.equal(r.status,401,path);console.log("OK unauthorized API",path)}
for(const path of ["/api/status","/api/models","/api/gems/docs"]){const r=await fetch(base+path,{method:path.endsWith("/docs")?"DELETE":"GET",redirect:"manual"});assert.equal(r.status,401,path);console.log("OK unauthorized API",path)}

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
