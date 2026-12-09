import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runStorageProbe,storageDiagnosticPath} from "../lib/providers/image-storage-probe.ts";
const owner="00000000-0000-4000-8000-000000000001",probe="00000000-0000-4000-8000-000000000002";
test("storage probe names cannot select existing user assets",()=>{
 assert.equal(storageDiagnosticPath(owner,probe),owner+"/_diagnostics/"+probe+".jpg");
 assert.equal(storageDiagnosticPath(owner,"../existing.jpg"),null);
 assert.equal(storageDiagnosticPath("another/account",probe),null);
});
test("synthetic storage probe checks upload, exact bytes, public denial and cleanup",async()=>{
 const calls=[];const result=await runStorageProbe({
  upload:async()=>{calls.push("upload");return true;},
  downloadMatches:async()=>{calls.push("download");return true;},
  anonymousDenied:async()=>{calls.push("denial");return true;},
  remove:async()=>{calls.push("cleanup");return true;}
 });
 assert.deepEqual(calls,["upload","download","denial","cleanup"]);
 assert.equal(result.passed,true);
});
test("unknown upload outcome still attempts cleanup without a second upload",async()=>{
 let uploads=0,removals=0;
 const r=await runStorageProbe({
  upload:async()=>{uploads++;throw Error("timeout");},
  downloadMatches:async()=>{assert.fail("must not download");},
  anonymousDenied:async()=>{assert.fail("must not probe absent object");},
  remove:async()=>{removals++;return true;}
 });
 assert.equal(r.passed,false);assert.equal(r.cleanup,true);assert.equal(uploads,1);assert.equal(removals,1);
});
test("public access or cleanup failure never passes",async()=>{
 for(const [anonymousDenied,cleanup] of [[false,true],[true,false]]){
  const r=await runStorageProbe({upload:async()=>true,downloadMatches:async()=>true,anonymousDenied:async()=>anonymousDenied,remove:async()=>cleanup});
  assert.equal(r.passed,false);
 }
});
test("admin probe is owner-only, origin checked, bounded and separate from production assets",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const route=read("app/api/admin/image-storage-probe/route.ts");
 assert.ok(route.indexOf("!isCoreOwnerId(user.id)")<route.indexOf("await probePrivateImageStorage("));
 assert.match(route,/validSpecialOrigin\(req/);
 assert.match(route,/new FixedWindowRateGate\(1,300000,10\)/);
 assert.match(route,/new WorkGate\(1\)/);
 assert.match(read("app/admin/page.tsx"),/isCoreOwnerId\(admin.id\)&&<ImageStorageReadiness\/>/);
 const adapter=read("lib/providers/image-storage-probe-server.ts");
 assert.match(adapter,/storageDiagnosticPath\(verifiedOwnerId,crypto.randomUUID\(\)\)/);
 assert.match(adapter,/upsert:false/);
 assert.match(adapter,/store.remove\(\[path\]\)/);
 assert.doesNotMatch(adapter,/requestProviderImage|reserveRequest|OPENROUTER_API_KEY/);
});
