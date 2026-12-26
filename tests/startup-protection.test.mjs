import assert from "node:assert/strict";
import test from "node:test";
import {readRecentHistory} from "../lib/chat/cloud-history.ts";
import {boundedRead} from "../lib/chat/bootstrap-timeout.ts";
import {checkNewPassword} from "../lib/core/new-password.ts";
import {landingSecurityHeaders} from "../lib/core/content-security-policy.ts";

test("initial window never implies deletion when older conversations exist",async()=>{
 const rows=Array.from({length:20},(_,i)=>({id:"c"+i,user_id:"a",updated_at:new Date().toISOString(),messages:[]}));
 for(const count of [20,21,2500]){
  const q={select(){return q},eq(){return q},order(){return q},limit(n){assert.equal(n,20);return q},abortSignal(){return {data:rows,count}}};
  const result=await readRecentHistory({from:()=>q},"a",new AbortController().signal);
  assert.equal(result.data.length,20);
  assert.equal(result.complete,count===20);
  assert.equal(result.deferred,count>20);
 }
});
test("a stalled account read can be abandoned without accepting its late result",async()=>{
 const controller=new AbortController(),late=Promise.withResolvers();
 const result=boundedRead(late.promise,controller.signal);
 controller.abort();
 await assert.rejects(result,{name:"AbortError"});
 late.resolve("ignored");
});
test("padded password range is scoped to auth and excludes password, cookies and full digest",async()=>{
 const policy=(auth)=>landingSecurityHeaders(new Headers(),false,false,auth).policy;
 assert.doesNotMatch(policy(false),/pwnedpasswords/);
 assert.match(policy(true),/https:\/\/api\.pwnedpasswords\.com\/range\//);
 const read=count=>async(url,options)=>{
  assert.equal(url,"https://api.pwnedpasswords.com/range/5BAA6");
  assert.equal(options.credentials,"omit");
  assert.equal(options.referrerPolicy,"no-referrer");
  assert.equal(options.headers["Add-Padding"],"true");
  assert.equal(options.body,undefined);
  return new Response("1E4C9B93F3F0682250B6CF8331B7EE68FD8:"+count+"\r\n"+("A".repeat(35)+":0\r\n").repeat(799));
 };
 await assert.rejects(checkNewPassword("password",read(1)),/sızıntısında/);
 await checkNewPassword("password",read(0));
 await assert.rejects(checkNewPassword("password",async()=>new Response("invalid")),/doğrulanamadı/);
 await assert.rejects(checkNewPassword("password",async()=>new Response(null,{status:503})),/doğrulanamadı/);
});
