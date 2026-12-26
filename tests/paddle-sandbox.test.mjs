import test from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {sandboxCheckout,sandboxReady,sandboxWebhook} from "../lib/billing/paddle-sandbox.ts";
import {landingSecurityHeaders} from "../lib/core/content-security-policy.ts";

const price="pri_"+"a".repeat(26),id="txn_"+"b".repeat(26);
const env={NEXT_PUBLIC_PADDLE_ENVIRONMENT:"sandbox",NEXT_PUBLIC_PADDLE_CLIENT_TOKEN:"test_fixture",NEXT_PUBLIC_PADDLE_PRICE_ID:price,PADDLE_API_KEY:"fixture",PADDLE_WEBHOOK_SECRET:"test_secret"};
test("only configured sandbox and sandbox client tokens are accepted",()=>{
 assert.ok(sandboxReady(env));
 for(const key of Object.keys(env))assert.equal(sandboxReady({...env,[key]:""}),false);
 assert.equal(sandboxReady({...env,NEXT_PUBLIC_PADDLE_ENVIRONMENT:"production"}),false);
 assert.equal(sandboxReady({...env,NEXT_PUBLIC_PADDLE_CLIENT_TOKEN:"live_example"}),false);
 assert.doesNotMatch(landingSecurityHeaders(new Headers(),false).policy,/paddle/);
 assert.match(landingSecurityHeaders(new Headers(),false,true).policy,/frame-src 'self' https:\/\/\*\.paddle\.com/);
});
test("transaction creation and verification bind owner, price and quantity",async()=>{
 let data;
 const send=async(url,options)=>{
  assert.equal(url,"https://sandbox-api.paddle.com/transactions"+(options.method==="GET"?"/"+id:""));
  if(options.method==="POST"){
   const body=JSON.parse(options.body);
   assert.deepEqual(body.items,[{price_id:price,quantity:1}]);
   data={custom_data:body.custom_data,id,status:"ready",items:[{price:{id:price},quantity:1}]};
  }
  return Response.json({data});
 };
 const begin=await sandboxCheckout(env,"owner",null,send);
 assert.deepEqual(await begin.json(),{transactionId:id,completed:false});
 data.status="completed";
 assert.equal((await (await sandboxCheckout(env,"owner",id,send)).json()).completed,true);
 assert.equal((await sandboxCheckout(env,"other",id,send)).status,502);
 data.items[0].quantity=2;
 assert.equal((await sandboxCheckout(env,"owner",id,send)).status,502);
 assert.equal((await sandboxCheckout(env,"owner","bad",send)).status,400);
});
test("sandbox webhook verifies original bytes and rejects stale or invalid deliveries",async()=>{
 const now=1730000000000,ts=now/1000;
 const body=JSON.stringify({event_type:"transaction.completed",event_id:"evt_"+"c".repeat(26),data:{text:"ödeme"}});
 const mac=createHmac("sha256",env.PADDLE_WEBHOOK_SECRET).update(ts+":"+body).digest("hex");
 const req=(text=body,sig="ts="+ts+";h1="+mac)=>new Request("https://example.invalid",{method:"POST",body:text,headers:{"Paddle-Signature":sig}});
 for(let i=0;i<2;i++)assert.equal((await sandboxWebhook(req(),env,now)).status,200);
 assert.equal((await sandboxWebhook(req(body+" "),env,now)).status,403);
 assert.equal((await sandboxWebhook(req(),env,now+6000)).status,403);
 assert.equal((await sandboxWebhook(req(body,"invalid"),env,now)).status,403);
 assert.equal((await sandboxWebhook(req(),{...env,NEXT_PUBLIC_PADDLE_ENVIRONMENT:"live"},now)).status,503);
});
