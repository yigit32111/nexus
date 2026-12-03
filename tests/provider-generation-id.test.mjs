import test from "node:test";
import assert from "node:assert/strict";
import {openRouterGenerationId,observeGenerationIdentity,generationLogFields} from "../lib/chat/provider-generation-id.ts";
import {newProviderStreamState,consumeProviderStream} from "../lib/chat/provider-stream.ts";
test("only bounded OpenRouter generation IDs are accepted",()=>{
 assert.equal(openRouterGenerationId("gen-123Ab_c"),"gen-123Ab_c");
 for(const value of [null,123,"gen-","chatcmpl-123","gen-../secret","gen-"+"a".repeat(157),"https://example.com"])assert.equal(openRouterGenerationId(value),undefined);
 assert.deepEqual(generationLogFields("gen-123",false),{});
 assert.deepEqual(generationLogFields("gen-123",true),{provider_generation_id:"gen-123"});
});
test("conflicting generation IDs cannot be correlated",()=>{
 const a=observeGenerationIdentity({conflict:false},"gen-a");
 assert.deepEqual(observeGenerationIdentity(a,"gen-a"),a);
 const conflict=observeGenerationIdentity(a,"gen-b");
 assert.deepEqual(conflict,{conflict:true});
 assert.deepEqual(observeGenerationIdentity(conflict,"gen-a"),conflict);
});
test("stream collects a consistent generation ID even without final usage",async()=>{
 const state=newProviderStreamState();
 await consumeProviderStream(new Response('data: {"id":"gen-abc","choices":[{"delta":{"content":"hello"}}]}\n\n').body,state,{onContent:()=>{},onReasoning:()=>{},shouldStop:()=>false});
 assert.equal(state.generation.id,"gen-abc");
 assert.equal(state.providerUsage,undefined);
});
