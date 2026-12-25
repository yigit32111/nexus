import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {memoryCandidates,semanticMemory} from "../lib/providers/openai-memory.ts";
import {parseImageRequest,generateOpenAIImage,IMAGE_MODEL,IMAGE_RESERVATION} from "../lib/providers/openai-image.ts";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const approved={category:"Tercih",text:"Kısa yanıtlar",approved:true};
const pending={category:"Tercih",text:"Onaylanmamış",approved:false};
const deleted={category:"Proje",text:"Silinen kayıt",approved:true};
const current="• [Tercih] Kısa yanıtlar\n• [Tercih] Onaylanmamış\n• [Profil] Başka kayıt";
test("semantic memory sends only approved entries still present in current account preferences",()=>{
 assert.deepEqual(memoryCandidates([approved,pending,deleted],current,"yanıt"),["• [Tercih] Kısa yanıtlar"]);
 assert.deepEqual(memoryCandidates([],current,"yanıt"),[]);
});
test("semantic memory falls back locally when quota is unavailable",async()=>{
 const text=await semanticMemory({saved:[approved],current:"• [Tercih] Kısa yanıtlar",query:"Kısa yanıtlar",key:"fixture",signal:new AbortController().signal,reserve:async()=>false,fetcher:async()=>{throw Error("must not call provider")}});
 assert.match(text,/Kısa yanıtlar/);
});
test("semantic memory validates provider matches and adds only account-approved results",async()=>{
 const v=Array.from({length:256},(_,i)=>i===0?1:0);
 const text=await semanticMemory({saved:[approved,pending,deleted],current,query:"anlatım biçimi",key:"fixture",signal:new AbortController().signal,reserve:async cost=>cost===2000,fetcher:async(url,options)=>{
  assert.equal(url,"https://api.openai.com/v1/embeddings");
  assert.deepEqual(JSON.parse(options.body).input,["anlatım biçimi","• [Tercih] Kısa yanıtlar"]);
  return Response.json({model:"text-embedding-3-small",data:[{index:0,embedding:v},{index:1,embedding:v}]});
 }});
 assert.equal(text,"• [Tercih] Kısa yanıtlar");
});
test("image adapter only accepts fixed safe parameters and validates response",async()=>{
 const request=parseImageRequest({prompt:"Bir orman",size:"1024x1024"});
 assert.ok(request);assert.equal(parseImageRequest({prompt:"x",size:"auto"}),null);
 assert.equal(parseImageRequest({prompt:"x",size:"1024x1024",moderation:"low"}),null);
 assert.equal(parseImageRequest({prompt:"a".repeat(801),size:"1024x1024"}),null);
 assert.equal(IMAGE_RESERVATION,250000);
 const bytes=Buffer.from([255,216,255,224,255,217]);
 const result=await generateOpenAIImage(request,"fixture",new AbortController().signal,async(url,options)=>{
  assert.equal(url,"https://api.openai.com/v1/images/generations");
  assert.equal(options.redirect,"error");
  const body=JSON.parse(options.body);
  assert.equal(body.model,IMAGE_MODEL);assert.equal(body.n,1);assert.equal(body.moderation,"auto");assert.equal(body.quality,"medium");assert.equal(body.output_format,"jpeg");
  return Response.json({data:[{b64_json:bytes.toString("base64")}]});
 });
 assert.deepEqual(result,{ok:true,bytes});
 const invalid=await generateOpenAIImage(request,"fixture",new AbortController().signal,async()=>Response.json({data:[{b64_json:"YWJj"}]}));
 assert.deepEqual(invalid,{ok:false,status:502});
});
test("paid feature gates and account scope precede external provider calls",()=>{
 const image=read("app/api/image/generate/route.ts"),chat=read("lib/chat/server/context.ts"),call=image.indexOf("await requestProviderImage(");
 for(const marker of ["!isCoreOwnerId(user.id)",'if(!provider)','await reserveRequest(user.id,"image",provider.name==="openrouter"?OPENROUTER_GENERATION_RESERVATION:IMAGE_RESERVATION)'])assert.ok(image.indexOf(marker)>=0&&image.indexOf(marker)<call,marker);
 const service=read("lib/chat/memory-service.ts");
 assert.ok(chat.includes('timed("memoryRank",()=>hybridRecall'));
 assert.ok(service.includes('data.prefs.openaiMemory===true'));
 assert.ok(service.includes('.eq("user_id",user.id).abortSignal'));
 assert.ok(chat.includes('preferences.openaiMemory===true&&isCoreOwnerId(user.id)'));
 assert.ok(service.includes('reserve:cost=>reserveRequest(user.id,"chat",cost)'));
 assert.ok(read("app/studio/images/page.tsx").includes("!isCoreOwnerId(user.id)"));
 assert.ok(read("components/WorkspaceToolMenu.tsx").includes('imageEnabled&&<Link href="/studio/images"'));
 assert.match(read(".env.example"),/NEXUS_MEMORY_ENABLED=false/);
 assert.match(read(".env.example"),/NEXUS_IMAGE_ENABLED=false/);
});
