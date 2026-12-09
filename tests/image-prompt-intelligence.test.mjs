import test from "node:test";
import assert from "node:assert/strict";
import {chatImageSize} from "../lib/chat/image-prompt.ts";
import {parseVisualPrompt,rewriteVisualPrompt} from "../lib/providers/image-prompt-intelligence.ts";
const route={model:{id:"test/free:free",supported:["response_format"]},maxPrice:{prompt:0,completion:0,request:0,image:0}};
test("only supported explicit aspect ratios change the default canvas",()=>{
 assert.equal(chatImageSize("Bir kedi çiz, en-boy oranı 3:2"),"1536x1024");
 assert.equal(chatImageSize("Bir şehir, boyut: 1024×1536"),"1024x1536");
 for(const text of ["Bir kedi","Bir kedi 3:2","Bir kedi, format: 16:9",'Üzerinde "format: 3:2" yazan tabela'])assert.equal(chatImageSize(text),"1024x1024");
});
test("prompt response schema is bounded and rejects arbitrary fields",()=>{
 assert.equal(parseVisualPrompt('{"prompt":"Çay tutan insan"}'),"Çay tutan insan");
 for(const raw of ['{"prompt":"x","model":"paid"}','{"prompt":""}','{"prompt":42}',JSON.stringify({prompt:"x".repeat(801)})])assert.equal(parseVisualPrompt(raw),null);
});
test("verified free rewrite retains original prompt and no paid fallback",async()=>{
 const original="bana elinde çay tutan insan yap";
 const response=await rewriteVisualPrompt(original,route,"fixture",new AbortController().signal,async(url,options)=>{
  const body=JSON.parse(options.body);assert.equal(body.provider.max_price.prompt,0);assert.equal(body.provider.allow_fallbacks,false);
  assert.deepEqual(JSON.parse(body.messages[1].content),{request:original});
  return Response.json({model:route.model.id,usage:{cost:0},choices:[{finish_reason:"stop",message:{content:'{"prompt":"Elinde çay tutan insan."}'}}]});
 });
 assert.equal(response.prompt,original+"\nElinde çay tutan insan.");
});
test("unverified cost, incorrect model, paid route or invalid reply preserve original",async()=>{
 for(const [model,cost] of [[route.model.id,undefined],[route.model.id,.01],["other",0]]){
 const result=await rewriteVisualPrompt("kedi",route,"fixture",new AbortController().signal,async()=>Response.json({model,usage:{cost},choices:[{finish_reason:"stop",message:{content:'{"prompt":"başka"}'}}]}));
 assert.equal(result.prompt,"kedi");
 }
 const result=await rewriteVisualPrompt("kedi",{...route,maxPrice:{...route.maxPrice,prompt:1}},"fixture",new AbortController().signal,async()=>{throw Error("must not dispatch")});assert.equal(result.prompt,"kedi");
});
