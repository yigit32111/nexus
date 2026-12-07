import test from "node:test";
import assert from "node:assert/strict";
import {parseOpenAIPromptModeration,createOpenAIPromptClassifier,combineVideoModeration} from "../lib/providers/openai-video-moderation.ts";
const names=["harassment","harassment/threatening","hate","hate/threatening","illicit","illicit/violent","self-harm","self-harm/intent","self-harm/instructions","sexual","sexual/minors","violence","violence/graphic"];
const fields=v=>Object.fromEntries(names.map(n=>[n,v]));
const clean=()=>({model:"omni-moderation-2024-09-26",results:[{flagged:false,categories:fields(false),category_scores:fields(0.01),category_applied_input_types:fields(["text"])}]});
const signal=()=>new AbortController().signal;
test("complete text classification passes only as a partial signal",()=>{
 assert.equal(parseOpenAIPromptModeration(clean()),"pass");
 const a=clean();a.results[0].flagged=true;assert.equal(parseOpenAIPromptModeration(a),"block");
 const b=clean();b.results[0].categories.violence=true;assert.equal(parseOpenAIPromptModeration(b),"block");
 const c=clean();delete c.results[0].category_scores.violence;assert.equal(parseOpenAIPromptModeration(c),"unavailable");
 const d=clean();d.results[0].category_applied_input_types.violence=["image"];assert.equal(parseOpenAIPromptModeration(d),"unavailable");
 assert.equal(parseOpenAIPromptModeration({model:"unknown",results:[]}),"unavailable");
});
test("fixed endpoint sends only prompt text and uses bounded response",async()=>{
 let calls=0;const classify=createOpenAIPromptClassifier("fixture-key",async(url,init)=>{calls++;assert.equal(url,"https://api.openai.com/v1/moderations");assert.equal(init.method,"POST");assert.equal(init.redirect,"error");assert.deepEqual(JSON.parse(init.body),{model:"omni-moderation-latest",input:"A paper boat"});return Response.json(clean());});
 assert.equal(await classify("A paper boat",signal()),"pass");assert.equal(calls,1);
});
test("missing credentials, errors, oversized responses and abort are unavailable",async()=>{
 let calls=0;const send=async()=>{calls++;return new Response("x".repeat(32769),{headers:{"Content-Type":"application/json"}});};
 assert.equal(await createOpenAIPromptClassifier(undefined,send)("A boat",signal()),"unavailable");assert.equal(calls,0);
 assert.equal(await createOpenAIPromptClassifier("fixture-key",send)("A boat",signal()),"unavailable");
 const c=new AbortController();c.abort();assert.equal(await createOpenAIPromptClassifier("fixture-key",send)("A boat",c.signal),"unavailable");assert.equal(calls,1);
 assert.equal(await createOpenAIPromptClassifier("fixture-key",async()=>new Response(null,{status:429}))("A boat",signal()),"unavailable");
});
test("partial classifier cannot approve generation or media alone",async()=>{
 const pass=async()=>"pass";assert.equal(combineVideoModeration(pass,null),null);
 let calls=0;const full={prompt:async()=>{calls++;return null;},media:async()=>null};
 assert.equal(await combineVideoModeration(pass,full).prompt({prompt:"A boat"},signal()),null);assert.equal(calls,1);
 const blocked=combineVideoModeration(async()=>"block",full);
 assert.equal((await blocked.prompt({prompt:"A boat"},signal())).decision,"block");assert.equal(calls,1);
 assert.equal(await blocked.media(new Uint8Array(12),signal()),null);
});
