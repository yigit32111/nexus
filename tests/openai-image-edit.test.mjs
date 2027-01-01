import test from "node:test";
import assert from "node:assert/strict";
import {parseEditRequest,editOpenAIImage,IMAGE_MODEL,MAX_EDIT_BYTES} from "../lib/providers/openai-image.ts";
import {readFileSync} from "node:fs";
const data=bytes=>"data:image/jpeg;base64,"+Buffer.from(bytes).toString("base64");
const bytes=Buffer.from([255,216,255,224,255,217]);
test("edit input accepts one bounded JPEG, rejects extra settings and unsupported images",()=>{
 const request={prompt:"Add a tree",size:"1024x1024",image:data(bytes)};
 assert.ok(parseEditRequest(request));
 for(const bad of [{...request,image:"https://example.invalid/image.jpg"},{...request,image:data([1,2,3])},{...request,image:"data:image/svg+xml;base64,AAAA"},{...request,moderation:"low"},{...request,image:data(Buffer.alloc(MAX_EDIT_BYTES+1))}])assert.equal(parseEditRequest(bad),null);
});
test("image edits use fixed multipart parameters and validate the response",async()=>{
 const request=parseEditRequest({prompt:"Add a tree",size:"1024x1024",image:data(bytes)});
 assert.ok(request);
 const result=await editOpenAIImage(request,"fixture",new AbortController().signal,async(url,options)=>{
  assert.equal(url,"https://api.openai.com/v1/images/edits");
  assert.equal(options.redirect,"error");
  assert.equal(options.body.get("model"),IMAGE_MODEL);
  assert.equal(options.body.get("moderation"),"auto");
  assert.equal(options.body.get("n"),"1");
  assert.deepEqual(Buffer.from(await options.body.get("image").arrayBuffer()),bytes);
  return Response.json({data:[{b64_json:bytes.toString("base64")}]});
 });
 assert.deepEqual(result,{ok:true,bytes});
});
test("edit and generation share owner authorization, quotas and concurrency gate",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 for(const path of ["app/api/image/generate/route.ts","app/api/image/edit/route.ts"]){
  const route=read(path);
  assert.ok(route.includes("!isCoreOwnerId(user.id)"));
  assert.ok(route.includes(path.includes("/generate/")?'await reserveRequest(user.id,"image",provider.name==="openrouter"?OPENROUTER_GENERATION_RESERVATION:IMAGE_RESERVATION)':'await reserveRequest(user.id,"image",IMAGE_RESERVATION)'));
  assert.ok(route.includes("const {rate,work}=imageGates"));
 }
 assert.match(read("lib/chat/workspace-image.ts"),/fetch\("\/api\/image\/generate"/);
 assert.doesNotMatch(read("lib/chat/workspace-image.ts"),/\/api\/image\/edit/);
});
