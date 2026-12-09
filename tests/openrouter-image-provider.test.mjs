import test from "node:test";
import assert from "node:assert/strict";
import {ownerImageQuotaDisabled,imageProviderConfig,requestProviderImage,OPENROUTER_IMAGE_MODEL} from "../lib/providers/image-provider.ts";
const signal=new AbortController().signal;
const bytes=Buffer.from([255,216,255,224,255,217]);
test("image provider is explicitly selected, disabled by default, and credentials stay provider-specific",()=>{
 assert.equal(imageProviderConfig({OPENROUTER_API_KEY:"fixture"}),null);
 assert.equal(imageProviderConfig({NEXUS_IMAGE_ENABLED:"true",OPENROUTER_API_KEY:"fixture"}),null);
 assert.deepEqual(imageProviderConfig({NEXUS_IMAGE_ENABLED:"true",NEXUS_IMAGE_PROVIDER:"openrouter",OPENROUTER_API_KEY:"fixture"}),{name:"openrouter",key:"fixture"});
 assert.equal(imageProviderConfig({NEXUS_IMAGE_ENABLED:"true",NEXUS_IMAGE_PROVIDER:"openrouter",AI_BASE_URL:"https://example.invalid",AI_API_KEY:"other"}),null);
});
test("OpenRouter generation and edit request one JPEG and never fetch reference URLs",async()=>{
 for(const request of [{prompt:"A forest",size:"1536x1024"},{prompt:"A forest",size:"1536x1024",image:bytes,mime:"image/jpeg"}]){
  const result=await requestProviderImage(request,{name:"openrouter",key:"fixture"},signal,async(url,options)=>{
   assert.equal(url,"https://openrouter.ai/api/v1/images");
   assert.equal(options.redirect,"error");
   const body=JSON.parse(options.body);
   assert.equal(body.model,OPENROUTER_IMAGE_MODEL);
   assert.equal(body.aspect_ratio,"3:2");
   assert.equal(body.n,1);
   assert.equal(body.output_format,"jpeg");
   if(request.image)assert.deepEqual(body.input_references,[{type:"image_url",image_url:{url:"data:image/jpeg;base64,"+bytes.toString("base64")}}]);
   else assert.equal(body.input_references,undefined);
   return Response.json({data:[{b64_json:bytes.toString("base64")}]});
  });
  assert.deepEqual(result,{ok:true,bytes});
 }
});
test("OpenRouter errors and malformed response are handled without automatic paid retries",async()=>{
 for(const status of [402,429]){
  let count=0;
  const result=await requestProviderImage({prompt:"A forest",size:"1024x1024"},{name:"openrouter",key:"fixture"},signal,async()=>{count++;return new Response(null,{status});});
  assert.equal(count,1);assert.deepEqual(result,{ok:false,status});
 }
 const result=await requestProviderImage({prompt:"A forest",size:"1024x1024"},{name:"openrouter",key:"fixture"},signal,async()=>Response.json({data:[{b64_json:"YWJj"}]}));
 assert.deepEqual(result,{ok:false,status:502});
});

test("owner image quota exemption is explicit and limited to OpenRouter",()=>{
 const config={name:"openrouter",key:"fixture"};
 assert.equal(ownerImageQuotaDisabled(config,{}),false);
 assert.equal(ownerImageQuotaDisabled(config,{NEXUS_OWNER_IMAGE_QUOTA_DISABLED:"true"}),true);
 assert.equal(ownerImageQuotaDisabled({name:"openai",key:"fixture"},{NEXUS_OWNER_IMAGE_QUOTA_DISABLED:"true"}),false);
 assert.equal(ownerImageQuotaDisabled(null,{NEXUS_OWNER_IMAGE_QUOTA_DISABLED:"true"}),false);
});
