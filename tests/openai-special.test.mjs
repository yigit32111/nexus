import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseSpecialRequest,reservationFor,runSpecial,rankEmbeddingResults,EMBEDDING_MODEL,SPEECH_MODEL} from "../lib/providers/openai-special.ts";
const vector=(i)=>Array.from({length:256},(_,j)=>i===j?1:0);
test("special requests accept only bounded text and fixed feature identifiers",()=>{
 assert.deepEqual(parseSpecialRequest({kind:"speech",text:" hello "}),{kind:"speech",text:"hello"});
 assert.equal(parseSpecialRequest({kind:"speech",text:"a".repeat(601)}),null);
 assert.equal(parseSpecialRequest({kind:"speech",text:"hi",model:"unknown"}),null);
 assert.equal(parseSpecialRequest({kind:"knowledge",query:"test",documents:Array(9).fill("x")}),null);
 assert.equal(parseSpecialRequest({kind:"image",text:"test"}),null);
 assert.ok(reservationFor("speech")>0&&reservationFor("knowledge")>0);
});
test("semantic ranking validates model, vector dimensions and response indices",()=>{
 const payload={model:EMBEDDING_MODEL,data:[{index:2,embedding:vector(1)},{index:0,embedding:vector(0)},{index:1,embedding:vector(0)}]};
 assert.deepEqual(rankEmbeddingResults(payload,["relevant","other"]),[{text:"relevant",similarity:1},{text:"other",similarity:0}]);
 assert.equal(rankEmbeddingResults({...payload,model:"wrong"},["a","b"]),null);
 assert.equal(rankEmbeddingResults({...payload,data:[payload.data[0],payload.data[0],payload.data[2]]},["a","b"]),null);
});
test("speech and semantic search use fixed provider endpoints without retries",async()=>{
 const signal=new AbortController().signal;
 const a=await runSpecial({kind:"speech",text:"hello"},"fixture",signal,async(url,options)=>{
  assert.equal(url,"https://api.openai.com/v1/audio/speech");
  assert.equal(options.redirect,"error");assert.equal(JSON.parse(options.body).model,SPEECH_MODEL);
  return new Response(new Uint8Array([1,2,3]),{headers:{"content-type":"audio/mpeg"}});
 });
 assert.deepEqual(a,{ok:true,kind:"speech",audio:"AQID"});
 const b=await runSpecial({kind:"knowledge",query:"q",documents:["one"]},"fixture",signal,async(url,options)=>{
  assert.equal(url,"https://api.openai.com/v1/embeddings");
  assert.deepEqual(JSON.parse(options.body).input,["q","one"]);
  return Response.json({model:EMBEDDING_MODEL,data:[{index:0,embedding:vector(0)},{index:1,embedding:vector(0)}]});
 });
 assert.deepEqual(b,{ok:true,kind:"knowledge",matches:[{text:"one",similarity:1}]});
});
test("paid special API checks owner, feature flag, and budget before provider call",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const route=read("app/api/admin/openai-special/route.ts"),call=route.indexOf("await runSpecial(request,key");
 for(const check of ["!isCoreOwnerId(user.id)",'NEXUS_OPENAI_SPECIAL_ENABLED!=="true"','await reserveRequest(user.id,"chat",reservationFor(request.kind))'])assert.ok(route.indexOf(check)>=0&&route.indexOf(check)<call,check);
 assert.match(read(".env.example"),/NEXUS_OPENAI_SPECIAL_ENABLED=false/);
 assert.doesNotMatch(read("components/OpenAISpecialTools.tsx"),/process\.env|Bearer|api\.openai\.com/);
});
