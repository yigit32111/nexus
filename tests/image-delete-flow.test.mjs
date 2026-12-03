import test from "node:test";
import assert from "node:assert/strict";
import {deleteImageAsset,parseImageDeleteRequest,IMAGE_DELETE_CONFIRMATION} from "../lib/providers/image-delete-flow.ts";
const id="00000000-0000-4000-8000-000000000001";
test("explicit confirmation and opaque asset identifier required",()=>{
 assert.equal(parseImageDeleteRequest({assetId:id,confirmation:IMAGE_DELETE_CONFIRMATION}),id);
 for(const raw of [{assetId:id},{assetId:id,confirmation:true},{assetId:"../secret",confirmation:IMAGE_DELETE_CONFIRMATION},{assetId:id,confirmation:IMAGE_DELETE_CONFIRMATION,userId:id}])assert.equal(parseImageDeleteRequest(raw),undefined);
});
test("deletion only settles after verified object absence",async()=>{
 const calls=[];
 const ops={claim:async()=>{calls.push("claim");return true},removeAndVerifyAbsent:async()=>{calls.push("remove");return true},finish:async()=>{calls.push("finish");return true}};
 assert.equal(await deleteImageAsset(id,ops),"deleted");
 assert.deepEqual(calls,["claim","remove","finish"]);
});
test("denied claim or ambiguous removal never frees quota",async()=>{
 const ops={claim:async()=>false,removeAndVerifyAbsent:async()=>{assert.fail("must not remove")},finish:async()=>{assert.fail("must not finish")}};
 assert.equal(await deleteImageAsset(id,ops),"denied");
 for(const removeAndVerifyAbsent of [async()=>false,async()=>{throw Error("timeout")}]){
  assert.equal(await deleteImageAsset(id,{...ops,claim:async()=>true,removeAndVerifyAbsent}),"unresolved");
 }
});
