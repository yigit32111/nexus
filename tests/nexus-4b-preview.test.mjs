import test from "node:test";
import assert from "node:assert/strict";
import {parsePreviewInput,previewConfig,parseWorkerResult,reservePreview,requestNexus4b} from "../lib/providers/nexus-4b-preview.ts";
const env={NEXUS_4B_PREVIEW_ENABLED:"true",NEXUS_4B_PREVIEW_BUDGET_APPROVED:"true",NEXUS_4B_ENDPOINT_ID:"test123",NEXUS_4B_API_KEY:"fixture",UPSTASH_REDIS_REST_URL:"https://fixture.upstash.io",UPSTASH_REDIS_REST_TOKEN:"fixture"};
const signal=new AbortController().signal;
const input={mode:"router",message:"test"};
const output={status:"COMPLETED",output:{model:"NEXUS-4B-Beta2",route:"chat",valid_json:true,fallback:false,generation_seconds:1}};
test("disabled by default and requires budget approval and fixed endpoint id",()=>{
 assert.equal(previewConfig({}),null);
 assert.equal(previewConfig({...env,NEXUS_4B_PREVIEW_BUDGET_APPROVED:"false"}),null);
 assert.equal(previewConfig({...env,NEXUS_4B_ENDPOINT_ID:"https://bad.test"}),null);
 assert.ok(previewConfig(env));
});
test("only explicit single text message accepted",()=>{
 assert.deepEqual(parsePreviewInput(input),input);
 for(const x of [null,[],{...input,extra:1},{mode:"router",message:" "},{mode:"chat",message:"x".repeat(1001)},{mode:"other",message:"x"}])assert.equal(parsePreviewInput(x),null);
});
test("strict result, no tool dispatch on fallback or model mismatch",()=>{
 assert.deepEqual(parseWorkerResult(output,"router"),{model:"NEXUS-4B-Beta2",route:"chat",generationSeconds:1});
 assert.equal(parseWorkerResult({...output,status:"IN_QUEUE"},"router"),null);
 assert.equal(parseWorkerResult({...output,output:{...output.output,fallback:true}},"router"),null);
 assert.equal(parseWorkerResult({...output,output:{...output.output,route:"other"}},"router"),null);
 assert.equal(parseWorkerResult(output,"chat"),null);
});
test("no outbound inference when disabled, no retry on error",async()=>{
 let calls=0;
 const fetcher=async()=>{calls++;return new Response(null,{status:429});};
 assert.equal(await requestNexus4b(input,{},signal,fetcher),null);
 assert.equal(calls,0);
 assert.equal(await requestNexus4b(input,env,signal,fetcher),null);
 assert.equal(calls,1);
});
test("bounded authenticated request uses fixed host and router limit",async()=>{
 const r=await requestNexus4b(input,env,signal,async(url,init)=>{
  assert.equal(url,"https://api.runpod.ai/v2/test123/runsync");
  assert.equal(init.redirect,"error");assert.equal(init.headers.Authorization,"Bearer fixture");
  assert.equal(JSON.parse(init.body).input.max_new_tokens,48);
  return Response.json(output);
 });
 assert.equal(r.route,"chat");
});
test("Redis reservation fails closed and does not retry",async()=>{
 for(const [value,expected] of [[1,"allowed"],[0,"limited"],[-1,"unavailable"]]){
  let calls=0;
  const actual=await reservePreview(env,signal,async(url,init)=>{calls++;assert.equal(url,"https://fixture.upstash.io");assert.equal(JSON.parse(init.body)[0],"EVAL");return Response.json({result:value});});
  assert.equal(actual,expected);assert.equal(calls,1);
 }
 assert.equal(await reservePreview(env,signal,async()=>{throw Error("offline");}),"unavailable");
});

test("reject malformed Redis replies even if result is 1",async()=>{
 for(const body of [{result:1,error:"bad"},[],null,{result:"1"}]){
  assert.equal(await reservePreview(env,signal,async()=>Response.json(body)),"unavailable");
 }
});
test("reserve uses a three-minute cooldown and daily cap",async()=>{
 const result=await reservePreview(env,signal,async(_,init)=>{
  const args=JSON.parse(init.body);
  assert.match(args[1],/c>=5/);
  assert.match(args[1],/'EX',180/);
  assert.match(args[3],/^nexus:4b-preview:day:/);
  return Response.json({result:1});
 });
 assert.equal(result,"allowed");
});
test("aborted and invalid inputs do not dispatch",async()=>{
 let calls=0;
 const fetcher=async()=>{calls++;return Response.json(output);};
 assert.equal(await requestNexus4b(input,env,AbortSignal.abort(),fetcher),null);
 assert.equal(await requestNexus4b({mode:"router",message:" "},env,signal,fetcher),null);
 assert.equal(await reservePreview(env,AbortSignal.abort(),fetcher),"unavailable");
 assert.equal(calls,0);
});
test("oversize and malformed worker payloads rejected",async()=>{
 for(const body of ["not json","x".repeat(65537),JSON.stringify({...output,output:{...output.output,generation_seconds:-1}})]){
  assert.equal(await requestNexus4b(input,env,signal,async()=>new Response(body)),null);
 }
});
test("chat sends trimmed text and fixed limit",async()=>{
 const answer=await requestNexus4b({mode:"chat",message:" test "},env,signal,async(_,init)=>{
  assert.deepEqual(JSON.parse(init.body).input,{mode:"chat",message:"test",max_new_tokens:128});
  return Response.json({status:"COMPLETED",output:{model:"NEXUS-4B-Beta1",answer:"ok",generation_seconds:0.5}});
 });
 assert.deepEqual(answer,{model:"NEXUS-4B-Beta1",answer:"ok",generationSeconds:0.5});
});

const localEnv={...env,NODE_ENV:"development",NEXUS_4B_LOCAL_DEV:"true",NEXUS_4B_LOCAL_API_KEY:"a".repeat(43),NEXUS_4B_PREVIEW_BUDGET_APPROVED:"false"};
test("local transport is explicit, dev only, and fails closed in production",()=>{
 assert.equal(previewConfig({...localEnv,NODE_ENV:"production"}),null);
 assert.equal(previewConfig({...localEnv,NODE_ENV:undefined}),null);
 assert.equal(previewConfig({...localEnv,NEXUS_4B_LOCAL_API_KEY:"bad"}),null);
 assert.equal(previewConfig({...localEnv,NEXUS_4B_PREVIEW_ENABLED:"false"}),null);
 assert.equal(previewConfig(localEnv).kind,"local");
});
test("local transport uses fixed loopback endpoint and raw worker output",async()=>{
 const result=await requestNexus4b(input,localEnv,signal,async(url,init)=>{
  assert.equal(url,"http://127.0.0.1:8765/v1/inference");
  assert.equal(init.headers.Authorization,"Bearer "+"a".repeat(43));
  assert.equal(init.redirect,"error");
  assert.deepEqual(JSON.parse(init.body),{input:{...input,max_new_tokens:48}});
  return Response.json(output.output);
 });
 assert.deepEqual(result,{model:"NEXUS-4B-Beta2",route:"chat",generationSeconds:1});
});
test("local flag in production never dispatches or falls back",async()=>{
 let calls=0;
 assert.equal(await requestNexus4b(input,{...localEnv,NODE_ENV:"production"},signal,async()=>{calls++;return Response.json(output);}),null);
 assert.equal(calls,0);
});

test("local quota keys are separate from production",async()=>{
 const result=await reservePreview(localEnv,signal,async(_,init)=>{
  const args=JSON.parse(init.body);
  assert.match(args[3],/^nexus:4b-preview:local:day:/);
  assert.equal(args[4],"nexus:4b-preview:local:cooldown");
  return Response.json({result:1});
 });
 assert.equal(result,"allowed");
});
