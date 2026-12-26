import test from "node:test";
import assert from "node:assert/strict";
import {applyPaddleEvent,livePaddle,startPro,paddlePortal,checkoutOpen} from "../lib/billing/paddle-pro.ts";
import {verifiedWebhook} from "../lib/billing/paddle-sandbox.ts";
import {createHmac} from "node:crypto";
const account="00000000-0000-4000-8000-000000000001";
const env={NEXT_PUBLIC_PADDLE_ENVIRONMENT:"production",NEXUS_BILLING_MODE:"live",PADDLE_API_KEY:"fake",PADDLE_CHECKOUT_ENABLED:"true",PADDLE_WEBHOOK_SECRET:"fixture",PADDLE_BINDING_SECRET:"k".repeat(32),PADDLE_PRICE_PRO:"pri_"+"a".repeat(26),NEXT_PUBLIC_PADDLE_CLIENT_TOKEN:"live_fixture"};
const price={id:env.PADDLE_PRICE_PRO,status:"active",billing_cycle:{interval:"month",frequency:1},unit_price:{amount:"24900",currency_code:"TRY"}};
const sub="sub_"+"a".repeat(26),id="txn_"+"b".repeat(26);
async function fixture(){
 const s={id:sub,items:[{price,quantity:1}],status:"active",customer_id:"ctm_test",updated_at:"2026-12-01T00:00:00Z",current_billing_period:{ends_at:"2027-01-01T00:00:00Z"}};
 const t={...s,id,origin:"api",status:"completed",currency_code:"TRY",subscription_id:sub,created_at:s.updated_at,details:{totals:{total:"24900"}}};
 const calls=[];
 const send=async(url,opt)=>{
  if(url.endsWith("/transactions")){
   s.custom_data=t.custom_data=JSON.parse(opt.body).custom_data;
  }
  return Response.json({data:url.includes("/prices/")?price:url.includes("/subscriptions/")?s:t});
 };
 assert.equal((await (await startPro(env,account,send)).json()).transactionId,id);
 const dispatch=(event_type,data={id})=>applyPaddleEvent(env,{event_type,data},async(n,a)=>{calls.push([n,a]);},send);
 return {dispatch,s,t,calls,send};
}
test("sandbox cannot grant live credit and the checkout switch can stop sales independently",async()=>{
 const sandbox={...env,NEXT_PUBLIC_PADDLE_ENVIRONMENT:"sandbox"};
 assert.equal(livePaddle(sandbox),false);
 await assert.rejects(startPro(sandbox,account));
 await assert.rejects(applyPaddleEvent(sandbox,{},()=>assert.fail()));
 assert.equal(checkoutOpen({...env,PADDLE_CHECKOUT_ENABLED:"false"}),false);
});
test("grant by transaction, renewal, partial and full refund",async()=>{
 const {dispatch,calls,t}=await fixture();
 await dispatch("transaction.completed");
 assert.equal(calls.at(-1)[1].p_amount,2000000);
 assert.equal(calls.at(-1)[1].p_user,account);
 const grant=calls.at(-1);
 await dispatch("transaction.completed");
 assert.deepEqual(calls.at(-1),grant);
 t.origin="subscription_recurring";t.id="txn_"+"c".repeat(26);
 t.billing_period={starts_at:"2027-01-01T00:00:00Z"};
 await dispatch("transaction.completed",{id:t.id});
 assert.equal(calls.at(-1)[1].p_start,t.billing_period.starts_at);
 assert.notEqual(calls.at(-1)[1].p_source,grant[1].p_source);
 const refund={transaction_id:t.id,status:"approved",action:"refund"};
 t.details.adjusted_totals={total:"12450"};
 await dispatch("adjustment.updated",refund);
 assert.equal(calls.at(-1)[1].p_amount,1000000);
 t.details.adjusted_totals.total="0";
 await dispatch("adjustment.created",refund);
 assert.equal(calls.at(-1)[1].p_refund,true);
});
test("current subscription status wins over delayed events, portal tokens stay private",async()=>{
 const {dispatch,calls,s,send}=await fixture();
 s.scheduled_change={action:"cancel"};
 await dispatch("subscription.updated",{id:sub});
 assert.equal(calls.at(-1)[1].p_status,"active");
 s.status="canceled";
 await dispatch("subscription.activated",{id:sub});
 assert.equal(calls.at(-1)[1].p_status,"expired");
 s.management_urls={cancel:"https://customer-portal.paddle.com/cpl_"+"a".repeat(26)+"?token=private"};
 const portal=await paddlePortal(env,account,sub,send);
 assert.doesNotMatch(await portal.text(),/private/);
});
test("invalid binding, pending refunds and forged webhooks cannot grant credit",async()=>{
 const {dispatch,calls,t}=await fixture();
 t.custom_data.nexus_account="00000000-0000-4000-8000-000000000002";
 await dispatch("transaction.completed");
 await dispatch("adjustment.updated",{status:"pending_approval",action:"refund"});
 assert.equal(calls.length,0);
 const now=1730000000000,body=JSON.stringify({event_id:"evt_"+"d".repeat(26),event_type:"transaction.completed",data:{id}});
 const mac=createHmac("sha256",env.PADDLE_WEBHOOK_SECRET).update(now/1000+":"+body).digest("hex");
 const req=b=>new Request("https://example.invalid",{method:"POST",body:b,headers:{"Paddle-Signature":"ts="+now/1000+";h1="+mac}});
 assert.equal((await verifiedWebhook(req(body+" "),env,async()=>calls.push("bad"),now)).status,403);
 assert.equal(calls.length,0);
 assert.equal((await verifiedWebhook(req(body),env,async()=>{throw Error("offline");},now)).status,503);
});
