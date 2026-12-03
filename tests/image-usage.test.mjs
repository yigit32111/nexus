import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {imageCostMicrousd,imageUsageRow} from "../lib/providers/image-usage.ts";
import {readImageResponse} from "../lib/providers/openai-image.ts";
test("only valid provider-reported costs are recorded",()=>{
 assert.equal(imageCostMicrousd({cost:0.03}),30000);
 assert.equal(imageCostMicrousd({cost:0}),0);
 for(const usage of [undefined,null,{}, {cost:-1},{cost:"0.03"},{cost:NaN},{cost:Infinity}])assert.equal(imageCostMicrousd(usage),undefined);
 const row=imageUsageRow("fixture","openrouter","fixture/model","image",undefined);
 assert.equal("cost_microusd" in row,false);
 assert.equal(imageUsageRow("fixture","openrouter","fixture/model","image",30000).cost_microusd,30000);
});
test("valid or invalid JPEG responses retain reported OpenRouter cost",async()=>{
 const bytes=Buffer.from([255,216,255,0,255,217]);
 const valid=await readImageResponse(Response.json({data:[{b64_json:bytes.toString("base64")}],usage:{cost:0.03}}),true);
 assert.equal(valid.ok,true);assert.equal(valid.costMicrousd,30000);
 const invalid=await readImageResponse(Response.json({data:[{b64_json:"YWJj"}],usage:{cost:0.03}}),true);
 assert.equal(invalid.ok,false);assert.equal(invalid.costMicrousd,30000);
 const unknown=await readImageResponse(Response.json({data:[{b64_json:bytes.toString("base64")}]}),true);
 assert.equal("costMicrousd" in unknown,false);
});
test("usage logging remains behind verified account and reservation checks",()=>{
 for(const action of ["generate","edit"]){
  const src=readFileSync(new URL("../app/api/image/"+action+"/route.ts",import.meta.url),"utf8");
  assert.ok(src.indexOf("!isCoreOwnerId(user.id)")<src.indexOf("await requestProviderImage("));
  assert.ok(src.indexOf("await reserveRequest(")<src.indexOf("await requestProviderImage("));
  assert.ok(src.indexOf("await requestProviderImage(")<src.indexOf("await writeUsageLog("));
 }
});

test("server-generated operation identifiers keep unknown costs unknown",()=>{
 const id="00000000-0000-4000-8000-000000000001";
 const row=imageUsageRow("fixture","openrouter","fixture/model","image",undefined,id);
 assert.equal(row.id,id);
 assert.equal("cost_microusd" in row,false);
 assert.equal(imageUsageRow("fixture","openrouter","fixture/model","image",123,id).id,id);
 const admin=readFileSync(new URL("../utils/supabase/admin.ts",import.meta.url),"utf8");
 assert.match(admin,/upsert\(usage,\{onConflict:"id",ignoreDuplicates:true\}\)/);
 assert.match(admin,/AbortSignal.timeout\(2500\)/);
});
