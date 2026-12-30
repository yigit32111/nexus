import test from "node:test";
import assert from "node:assert/strict";
import {applyPaddleEvent,livePaddle,startExtra,startPro,paddlePortal,checkoutOpen} from "../lib/billing/paddle-pro.ts";
import {verifiedWebhook} from "../lib/billing/paddle-sandbox.ts";
import {createHmac} from "node:crypto";
const account="00000000-0000-4000-8000-000000000001";
const env={NEXT_PUBLIC_PADDLE_ENVIRONMENT:"production",NEXUS_BILLING_MODE:"live",PADDLE_API_KEY:"fake",PADDLE_CHECKOUT_ENABLED:"true",PADDLE_WEBHOOK_SECRET:"fixture",PADDLE_BINDING_SECRET:"k".repeat(32),PADDLE_PRICE_PRO:"pri_"+"a".repeat(26),NEXT_PUBLIC_PADDLE_CLIENT_TOKEN:"live_fixture"};
const price={id:env.PADDLE_PRICE_PRO,status:"active",billing_cycle:{interval:"month",frequency:1},unit_price:{amount:"24900",currency_code:"TRY"}};
const sub="sub_"+"a".repeat(26),id="txn_"+"b".repeat(26);
async function fixture(cfg=env,selected=price,offer="pro"){
 const s={id:sub,items:[{price:selected,quantity:1}],status:"active",customer_id:"ctm_test",updated_at:"2026-12-01T00:00:00Z",current_billing_period:{ends_at:"2027-01-01T00:00:00Z"}};
 const t={...s,id,origin:"api",status:"completed",currency_code:"TRY",subscription_id:sub,created_at:s.updated_at,details:{totals:{total:selected.unit_price.amount}}};
 const calls=[];
 const send=async(url,opt)=>{
  if(url.endsWith("/transactions")){
   s.custom_data=t.custom_data=JSON.parse(opt.body).custom_data;
  }
  return Response.json({data:url.includes("/prices/")?selected:url.includes("/subscriptions/")?s:t});
 };
 assert.equal((await (await startPro(cfg,account,send,offer)).json()).transactionId,id);
 const dispatch=(event_type,data={id})=>applyPaddleEvent(cfg,{event_type,data},async(n,a)=>{calls.push([n,a]);},send);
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

test("one-time packs require separate approval and never create a subscription",async()=>{
 const cfg={...env,PADDLE_PRICE_EXTRA:"pri_"+"z".repeat(26)};
 const pack={...price,id:cfg.PADDLE_PRICE_EXTRA,billing_cycle:null,unit_price:{amount:"14900",currency_code:"TRY"}};
 const t={id,status:"completed",origin:"api",currency_code:"TRY",created_at:"2026-12-01T00:00:00Z",
  items:[{quantity:1,price:pack}],details:{totals:{total:"14900"}}};
 const send=async(url,opt)=>{
  if(opt.body)t.custom_data=JSON.parse(opt.body).custom_data;
  return Response.json({data:url.includes("/prices/")?pack:t});
 };
 await assert.rejects(startExtra(cfg,account,send),/disabled/);
 cfg.PADDLE_EXTRA_CHECKOUT_ENABLED="true";
 await assert.rejects(startExtra({...cfg,PADDLE_CHECKOUT_ENABLED:"false"},account,send),/disabled/);
 await assert.rejects(startExtra({...cfg,PADDLE_PRICE_EXTRA:env.PADDLE_PRICE_PRO},account,send),/disabled/);
 pack.billing_cycle=price.billing_cycle;
 await assert.rejects(startExtra(cfg,account,send),/Price mismatch/);
 pack.billing_cycle=null;
 assert.equal((await (await startExtra(cfg,account,send)).json()).transactionId,id);
 const calls=[];
 const dispatch=(event_type="transaction.completed")=>applyPaddleEvent(cfg,{event_type,data:{id,transaction_id:id,status:"approved",action:"refund"}},async(n,a)=>calls.push([n,a]),send);
 cfg.PADDLE_EXTRA_CHECKOUT_ENABLED="false";
 await dispatch();
 assert.deepEqual(calls.map(c=>c[0]),["nexus_billing_mode","nexus_billing_grant"]);
 assert.deepEqual(calls[1][1],{p_source:"paddle/"+id,p_user:account,p_sub:null,p_start:t.created_at,p_amount:1500000,p_refund:false});
 await dispatch();
 assert.deepEqual(calls[3],calls[1]);
 t.details.adjusted_totals={total:"7450"};
 await dispatch("adjustment.updated");
 assert.equal(calls.at(-1)[1].p_amount,750000);
 t.details.adjusted_totals.total="0";
 await dispatch("adjustment.created");
 assert.equal(calls.at(-1)[1].p_refund,true);
 t.items[0].quantity=2;
 await assert.rejects(dispatch());
 t.items[0].quantity=1;
 t.custom_data.nexus_account="00000000-0000-4000-8000-000000000002";
 await assert.rejects(dispatch());
 assert.equal(calls.length,8);
});

test("Plus requires separate approval, binds its price and processes later renewals and refunds",async()=>{
 const cfg={...env,PADDLE_PRICE_PLUS:"pri_"+"p".repeat(26),PADDLE_PLUS_CHECKOUT_ENABLED:"false"};
 const plus={...price,id:cfg.PADDLE_PRICE_PLUS,unit_price:{amount:"49900",currency_code:"TRY"}};
 let fetched=false;
 await assert.rejects(startPro(cfg,account,async()=>{fetched=true;},"plus"),/disabled/);
 assert.equal(fetched,false);
 cfg.PADDLE_PLUS_CHECKOUT_ENABLED="true";
 await assert.rejects(fixture(cfg,price,"plus"),/Price mismatch/);
 const {dispatch,calls,t,s}=await fixture(cfg,plus,"plus");
 cfg.PADDLE_PLUS_CHECKOUT_ENABLED="false";
 await dispatch("transaction.completed");
 assert.equal(calls.at(-2)[1].p_offer,"plus");
 assert.equal(calls.at(-1)[1].p_amount,5000000);
 t.origin="subscription_recurring";
 t.billing_period={starts_at:"2027-01-01T00:00:00Z"};
 await dispatch("transaction.completed");
 assert.equal(calls.at(-1)[1].p_start,t.billing_period.starts_at);
 t.details.adjusted_totals={total:"24950"};
 await dispatch("adjustment.updated",{transaction_id:id,status:"approved",action:"refund"});
 assert.equal(calls.at(-1)[1].p_amount,2500000);
 calls.length=0;
 t.custom_data={...s.custom_data,nexus_offer:"pro"};
 await dispatch("transaction.completed");
 assert.equal(calls.length,0);
});
test("legacy Pro receipts without an offer marker remain valid",async()=>{
 const {dispatch,calls,t}=await fixture();
 delete t.custom_data.nexus_offer;
 await dispatch("transaction.completed");
 assert.equal(calls.at(-2)[1].p_offer,"pro");
});
test("fixed monthly checkout refuses overrides and totals above the posted price",async()=>{
 for(const offer of ["pro","plus"]){
  const cfg={...env,PADDLE_PRICE_PLUS:"pri_"+"p".repeat(26),PADDLE_PLUS_CHECKOUT_ENABLED:"true"};
  const selected=offer==="pro"?price:{...price,id:cfg.PADDLE_PRICE_PLUS,unit_price:{amount:"49900",currency_code:"TRY"}};
  const product={...selected,unit_price_overrides:[{country_codes:["TR"]}]};
  const send=async(url,opt)=>{
   if(!opt.body)return Response.json({data:product});
   assert.deepEqual(product.unit_price_overrides,[]);
   return Response.json({data:{id,currency_code:"TRY",items:[{quantity:1,price:selected}],
    custom_data:JSON.parse(opt.body).custom_data,details:{totals:{total:"60000"}}}});
  };
  await assert.rejects(startPro(cfg,account,send,offer),/Price mismatch/);
  product.unit_price_overrides=[];
  await assert.rejects(startPro(cfg,account,send,offer),/Transaction mismatch/);
 }
});
test("owner readiness discloses setting names only and respects separate product switches",async()=>{
 const {paddleChecks}=await import("../lib/billing/paddle-readiness.ts");
 assert.deepEqual(paddleChecks({},true),[]);
 const cfg={...env,PADDLE_PRICE_PLUS:"pri_"+"p".repeat(26),PADDLE_PRICE_EXTRA:"pri_"+"e".repeat(26),
  PADDLE_PLUS_CHECKOUT_ENABLED:"true",PADDLE_EXTRA_CHECKOUT_ENABLED:"true"};
 const states=available=>paddleChecks(cfg,available).map(row=>row.state);
 assert.deepEqual(states(true),["pass","pass","pass","pass"]);
 assert.deepEqual(states(undefined),["pass","unknown","unknown","unknown"]);
 assert.deepEqual(states(false),["pass","blocked","blocked","blocked"]);
 cfg.PADDLE_PLUS_CHECKOUT_ENABLED="false";
 assert.deepEqual(states(true),["pass","pass","blocked","pass"]);
 cfg.PADDLE_PRICE_EXTRA=cfg.PADDLE_PRICE_PLUS;
 assert.deepEqual(states(true),["pass","pass","blocked","blocked"]);
 await assert.rejects(startExtra(cfg,account,()=>assert.fail()),/disabled/);
 delete cfg.PADDLE_WEBHOOK_SECRET;
 const report=JSON.stringify(paddleChecks(cfg,true));
 assert.match(report,/PADDLE_WEBHOOK_SECRET/);
 for(const field of ["PADDLE_API_KEY","PADDLE_BINDING_SECRET","PADDLE_PRICE_PRO","NEXT_PUBLIC_PADDLE_CLIENT_TOKEN"])
  assert.ok(!report.includes(cfg[field]));
});
