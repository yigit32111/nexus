import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runImageLifecycleProbe} from "../lib/providers/image-lifecycle-probe.ts";
const id="00000000-0000-4000-8000-000000000001",bytes=Uint8Array.from([255,216,255,0,255,217]);
function fixture(){
 const calls=[];
 const step=name=>async()=>{calls.push(name);return true;};
 return {calls,ops:{persistence:{reserve:step("reserve"),upload:step("upload"),commit:step("commit"),releaseUnused:step("release")},readMatches:step("read"),inventoryMatches:step("inventory"),deletion:{claim:step("claim"),removeAndVerifyAbsent:step("remove"),finish:step("finish")},absent:step("absent")}};
}
test("synthetic lifecycle passes only after confirmed quota release",async()=>{
 const {calls,ops}=fixture();
 assert.equal((await runImageLifecycleProbe(id,bytes,ops)).passed,true);
 assert.deepEqual(calls,["reserve","upload","commit","read","inventory","claim","remove","finish","absent"]);
});
test("unconfirmed upload never deletes or releases a potentially live object",async()=>{
 const {calls,ops}=fixture();
 ops.persistence.upload=async()=>{calls.push("upload");throw Error("timeout");};
 assert.equal((await runImageLifecycleProbe(id,bytes,ops)).passed,false);
 assert.deepEqual(calls,["reserve","upload"]);
});
test("committed diagnostic is cleaned even when read fails",async()=>{
 const {calls,ops}=fixture();
 ops.readMatches=async()=>{throw Error("read failed");};
 const result=await runImageLifecycleProbe(id,bytes,ops);
 assert.equal(result.passed,false);assert.equal(result.quotaReleased,true);
 assert.deepEqual(calls,["reserve","upload","commit","claim","remove","finish","absent"]);
});
test("owner diagnostic accepts no asset selector and uses no inference",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const route=read("app/api/admin/image-lifecycle-probe/route.ts"),server=read("lib/providers/image-lifecycle-probe-server.ts");
 assert.match(route,/!isCoreOwnerId\(user.id\)/);
 assert.match(route,/validSpecialOrigin\(req/);
 assert.match(route,/probeImageLifecycle\(user.id\)/);
 assert.match(server,/crypto.randomUUID\(\)/);
 assert.match(server,/imageAssetPath\(ownerId,id\)/);
 assert.doesNotMatch(server,/requestProviderImage|reserveRequest|\.emptyBucket\(/);
});
