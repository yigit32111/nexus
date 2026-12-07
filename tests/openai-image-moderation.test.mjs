import test from "node:test";
import assert from "node:assert/strict";
import {createOpenAIImageClassifier,parseOpenAIImageModeration} from "../lib/providers/openai-video-moderation.ts";
const names=["sexual","self-harm","self-harm/intent","self-harm/instructions","violence","violence/graphic"];
const reply=()=>({model:"omni-moderation-latest",results:[{flagged:false,categories:Object.fromEntries(names.map(n=>[n,false])),category_scores:Object.fromEntries(names.map(n=>[n,0])),category_applied_input_types:Object.fromEntries(names.map(n=>[n,["image"]]))}]});
const png=Uint8Array.from([137,80,78,71,13,10,26,10,...Array(25).fill(0)]);
test("image signals are partial; missing categories or wrong input type fail closed",()=>{
 assert.equal(parseOpenAIImageModeration(reply()),"partial_pass");
 const bad=reply();bad.results[0].category_applied_input_types.violence=["text"];
 assert.equal(parseOpenAIImageModeration(bad),"unavailable");
 const blocked=reply();blocked.results[0].flagged=true;
 assert.equal(parseOpenAIImageModeration(blocked),"block");
});
test("image classifier sends bounded inline PNG to fixed moderation endpoint only",async()=>{
 let calls=0;
 const fn=createOpenAIImageClassifier("fixture-only",async(url,init)=>{
  calls++;assert.equal(url,"https://api.openai.com/v1/moderations");
  assert.equal(init.redirect,"error");
  const body=JSON.parse(init.body);
  assert.equal(body.model,"omni-moderation-latest");
  assert.equal(body.input[0].image_url.url,"data:image/png;base64,"+Buffer.from(png).toString("base64"));
  return Response.json(reply());
 });
 assert.equal(await fn(png,new AbortController().signal),"partial_pass");
 assert.equal(await fn(new Uint8Array(12),new AbortController().signal),"unavailable");
 assert.equal(calls,1);
});
test("missing credentials, provider errors and cancelled requests never approve",async()=>{
 let calls=0;
 const fake=async()=>{calls++;throw Error("fixture");};
 assert.equal(await createOpenAIImageClassifier(undefined,fake)(png,new AbortController().signal),"unavailable");
 assert.equal(await createOpenAIImageClassifier("fixture",fake)(png,new AbortController().signal),"unavailable");
 const c=new AbortController();c.abort();
 assert.equal(await createOpenAIImageClassifier("fixture",fake)(png,c.signal),"unavailable");
 assert.equal(calls,1);
});
