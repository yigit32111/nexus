import test from "node:test";
import assert from "node:assert/strict";
import {boundedText,searchChatWeb} from "../lib/core/chat-web-research.ts";
test("oversized research body does not await cancellation acknowledgement",{timeout:1000},async()=>{
 let cancelled=false;
 const body=new ReadableStream({start(c){c.enqueue(Uint8Array.of(1,2,3));},cancel(){cancelled=true;return new Promise(()=>{});}});
 assert.equal(await boundedText(new Response(body),2),"");
 assert.equal(cancelled,true);assert.equal(body.locked,false);
});
test("aborted research rejects partial text and releases a pending reader",{timeout:1000},async()=>{
 const c=new AbortController();let cancelled=false;
 const body=new ReadableStream({start(s){s.enqueue(new TextEncoder().encode("incomplete evidence"));},cancel(){cancelled=true;return new Promise(()=>{});}});
 const result=boundedText(new Response(body),1000,false,c.signal);
 c.abort();assert.equal(await result,"");
 assert.equal(cancelled,true);assert.equal(body.locked,false);
});
test("rejected HTTP response cancels body without waiting",{timeout:1000},async()=>{
 let cancelled=false;
 const body=new ReadableStream({cancel(){cancelled=true;return new Promise(()=>{});}});
 assert.equal(await boundedText(new Response(body,{status:503}),100),"");
 assert.equal(cancelled,true);
 assert.equal(await boundedText(new Response("limit",{status:429}),100,true),"limit");
});
test("byte limits preserve complete UTF-8 and reject oversized declared length",async()=>{
 const text="Türkçe 😀";const data=new TextEncoder().encode(text);
 const body=new ReadableStream({start(c){for(const byte of data)c.enqueue(Uint8Array.of(byte));c.close();}});
 assert.equal(await boundedText(new Response(body),data.length),text);
 assert.equal(await boundedText(new Response(text,{headers:{"Content-Length":"1000"}}),100),"");
});
test("research cancellation prevents partial sources from being returned",{timeout:1000},async()=>{
 const c=new AbortController();let calls=0;
 const fetcher=async()=>{calls++;return new Response(new ReadableStream({start(s){s.enqueue(new TextEncoder().encode('{"articles":['));},cancel(){return new Promise(()=>{});}}));};
 const pending=searchChatWeb("Türkiye haberler",c.signal,fetcher,"news");
 c.abort();assert.deepEqual(await pending,[]);assert.ok(calls>0);
});
