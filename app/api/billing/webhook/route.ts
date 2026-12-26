import {applyPaddleEvent,livePaddle} from "../../../../lib/billing/paddle-pro";
import {verifiedWebhook,sandboxWebhook} from "../../../../lib/billing/paddle-sandbox";
import {readRawBody} from "../../../../lib/core/raw-request-body";
import {createAdminClient} from "../../../../utils/supabase/admin";
import {lemonConfigured,matches,variant,checkEnvironment} from "../../../../lib/billing/server";
import {paymentDecision} from "../../../../lib/billing/payment-decision";
import {offerIds} from "../../../../lib/billing/offers";

export async function POST(req:Request) {
  if(req.headers.has("paddle-signature")){
    if(!livePaddle(process.env))return sandboxWebhook(req,process.env);
    return verifiedWebhook(req,process.env,event=>applyPaddleEvent(process.env,event,async(name,args)=>{
      const {data,error}=await createAdminClient().rpc(name,args).abortSignal(AbortSignal.timeout(2500));
      if(error||name==="nexus_billing_mode"&&data!==true)throw Error("Billing write failed");
    }));
  }
  if (!lemonConfigured()) return new Response(null,{status:503});
  const signature=req.headers.get("x-signature");
  if(!signature || !/^[a-f0-9]{64}$/.test(signature)) return new Response(null,{status:403});
  const body=await readRawBody(req,256_000,10000);
  if(!body.ok)return new Response(null,{status:body.status});
  if(!matches(body.bytes,signature))return new Response(null,{status:403});
  let raw:string;
  try{raw=new TextDecoder("utf-8",{fatal:true}).decode(body.bytes);}catch{return new Response(null,{status:400});}
  try {
    const {data,meta} = JSON.parse(raw);
    const a=data.attributes, store=process.env.LEMON_STORE_ID!;
    if (String(a.store_id)!==store || a.test_mode!==(process.env.NEXUS_BILLING_MODE==="test")) return new Response(null,{status:403});
    await checkEnvironment();
    const db=createAdminClient();
    const event=meta.event_name;
    let sku=offerIds.find(k=>variant(k)===String(a.variant_id ?? a.first_order_item?.variant_id));
    let user=meta.custom_data?.account;
    const proofValid=sku && typeof user==="string" && matches(["checkout",store,user,sku].join("|"),meta.custom_data?.proof);
    const ok=()=>new Response(null,{status:204});
    if (data.type==="subscriptions" && event.startsWith("subscription_")) {
      if(!sku || sku==="extra") return ok();
      if (!proofValid) {
        const {data:prior,error}=await db.from("nexus_billing_subscriptions").select("user_id").eq("id",data.id).maybeSingle();
        if(error || !prior) throw new Error("Subscription binding pending");
        user=prior.user_id;
      }
      const {error}=await db.rpc("nexus_billing_subscription",{p_id:String(data.id),p_user:user,p_offer:sku,p_status:a.status,p_updated:a.updated_at,p_end:a.ends_at || a.renews_at});
      if(error) throw error;
      return ok();
    }
    const invoice=data.type==="subscription-invoices" && ["subscription_payment_success","subscription_payment_refunded","subscription_payment_recovered"].includes(event);
    const topup=data.type==="orders" && sku==="extra" && ["order_created","order_refunded"].includes(event);
    if (!invoice && !topup) return ok();
    if (invoice) {
      const {data:sub,error}=await db.from("nexus_billing_subscriptions").select("user_id,offer").eq("id",String(a.subscription_id)).maybeSingle();
      if(error || !sub) throw new Error("Subscription event pending");
      sku=offerIds.find(k=>k===sub.offer);
      user=sub.user_id;
      if (!["initial","renewal"].includes(a.billing_reason)) return ok();
    } else if (!proofValid) return new Response(null,{status:403});
    if (!sku) return ok();
    const decision=paymentDecision(sku,event,a);
    if(decision.action==="ignore")return ok();
    if(decision.action==="retry")return new Response(null,{status:503});
    const {error}=await db.rpc("nexus_billing_grant",{p_source:data.type+"/"+data.id,p_user:user,
      p_sub:invoice?String(a.subscription_id):null,p_start:a.created_at,p_amount:decision.allowance,
      p_refund:decision.fullRefund});
    if(error) throw error;
    return ok();
  } catch {return new Response(null,{status:503});}
}
