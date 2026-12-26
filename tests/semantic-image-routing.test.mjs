import {chatPipelineSource} from "./chat-pipeline-source.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseModelDecision,requestModelDecision,semanticPlannerInstruction} from "../lib/core/model-intelligence.ts";
import {imageCreationPrompt,possibleIncompleteImageRequest,imageHandoffResponse} from "../lib/chat/tool-intent.ts";
const base={research:"none",thinking:"fast",workflow:false,cache:false,compress:false};
const route={model:{id:"test/free:free",supported:["response_format","temperature"]},maxPrice:{prompt:0,completion:0,request:0,image:0}};
const typo="Bana elinde muz tutan maymun ya";
test("semantic tool schema is strict and cannot add arbitrary instructions, prompts or prices",()=>{
 for(const tool of ["image","chat","clarify"])assert.deepEqual(parseModelDecision(JSON.stringify({...base,tool}),true),{...base,tool});
 assert.equal(parseModelDecision(JSON.stringify({...base,tool:"image"})),null);
 for(const d of [base,{...base,tool:"video"},{...base,tool:"image",prompt:"another prompt"},{...base,tool:"image",cache:true},{...base,tool:"image",research:"single"},{...base,tool:"image",workflow:true}])assert.equal(parseModelDecision(JSON.stringify(d),true),null);
});
test("same free planner can interpret previously unmatched intent with no additional inference",async()=>{
 assert.equal(imageCreationPrompt(typo),null);
 assert.match(semanticPlannerInstruction,/incomplete words/);
 assert.match(semanticPlannerInstruction,/maymun ya/);
 let calls=0;
 const result=await requestModelDecision({query:typo,key:"fixture",route,semanticTools:true,signal:new AbortController().signal,fetcher:async(_url,options)=>{
   calls++;
   const body=JSON.parse(options.body);
   assert.equal(body.messages[0].content,semanticPlannerInstruction);
   assert.deepEqual(JSON.parse(body.messages[1].content),{request:typo});
   assert.equal(body.provider.max_price.prompt,0);
   return Response.json({model:route.model.id,usage:{cost:0},choices:[{finish_reason:"stop",message:{content:JSON.stringify({...base,tool:"image"})}}]});
 }});
 assert.equal(calls,1);assert.equal(result.decision?.tool,"image");
});
test("failed semantic planning has clarification-only fallback without a paid call",()=>{
 assert.equal(possibleIncompleteImageRequest(typo),true);
 for(const q of ["Bana bir oyun yap","Bana bir hikaye ya","Görsel için prompt üret","Resim oluşturma","Bana kod yaz","Merhaba ya","Bana bir maymun hakkında metin ya"])assert.equal(possibleIncompleteImageRequest(q),false,q);
 const response=imageHandoffResponse();
 assert.equal(response.status,204);
 assert.equal(response.headers.get("X-Nexus-Tool-Dispatch"),"client_image");
 assert.equal(response.body,null);
});
test("only fresh typed user turns may hand off; existing image account and budget gates stay in place",()=>{
 const server=chatPipelineSource();
 const page=readFileSync(new URL("../lib/chat/workspace-send.ts",import.meta.url),"utf8");
 assert.match(server,/body\.semanticImageRouting===true&&lastUserIndex===messages\.length-1&&!attachments\.length/);
 assert.match(server,/if\(semanticTools&&result\.decision\.tool==="image"\)/);
 assert.match(server,/if\(semanticTools&&plannerMode==="fallback"&&possibleIncompleteImageRequest/);
 assert.ok(server.indexOf('result.decision.tool==="image"')<server.indexOf("await reserveCompletion("));
 assert.match(page,/const semanticImageRouting=area==="work"&&text===undefined&&!files\.length&&!editingMessageId/);
 assert.match(page,/await generateChatImage\(rawContent,rawContent,\{targetChatId,assistantId,controller\}\)/);
 const tool=readFileSync(new URL("../lib/chat/workspace-image.ts",import.meta.url),"utf8");
 assert.match(tool,/if\(imageStudioAccountId!==userId\)/);
 assert.match(tool,/X-Nexus-Image-Account":accountId/);
 assert.match(tool,/existing\.controller\.signal\.aborted/);
});

test("semantic planner distinguishes a visual scene request from a discussion of image synthesis",async()=>{
 const cases=[["Bana elinde çay tutan insan yap","image"],["Bana uzayda kaykay yapan kedi görseli","image"],["Difüzyonla görsel üretimi nasıl çalışır?","chat"],["uzayda kaykay yapan kedi için bir prompt yaz","chat"],["uzayda kaykay yapan kedi","clarify"]];
 for(const [query,tool] of cases){
  const result=await requestModelDecision({query,key:"fixture",route,semanticTools:true,signal:new AbortController().signal,fetcher:async(_url,options)=>{
   const body=JSON.parse(options.body);
   assert.match(body.messages[0].content,/entire sentence and the requested deliverable/);
   assert.match(body.messages[0].content,/Bana elinde çay tutan insan yap/);
   assert.match(body.messages[0].content,/pasted explanation of text encoding or denoising select chat/);
   assert.deepEqual(JSON.parse(body.messages[1].content),{request:query});
   assert.equal(body.provider.max_price.prompt,0);
   return Response.json({model:route.model.id,usage:{cost:0},choices:[{finish_reason:"stop",message:{content:JSON.stringify({...base,tool})}}]});
  }});
  assert.equal(result.decision?.tool,tool);
 }
});
