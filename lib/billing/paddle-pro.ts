import {createHmac,timingSafeEqual} from "node:crypto";
import {offers} from "./offers.ts";

type Env=Record<string,string|undefined>;
type Row=Record<string,unknown>;
type Rpc=(name:string,args:Row)=>Promise<void>;
const txn=/^txn_[a-z0-9]{26}$/,sub=/^sub_[a-z0-9]{26}$/;
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const asRow=(value:unknown):Row=>typeof value==="object"&&value&&!Array.isArray(value)?value as Row:{};
const money=(v:unknown)=>typeof v==="string"&&/^\d{1,12}$/.test(v)?Number(v):NaN;
const time=(v:unknown)=>typeof v==="string"?Date.parse(v):NaN;

export function livePaddle(env:Env){
 return paddlePrerequisites(env).length===0;
}
export function checkoutOpen(env:Env){
 return livePaddle(env)&&env.PADDLE_CHECKOUT_ENABLED==="true";
}
function extraConfigured(env:Env){
 return /^pri_[a-z0-9]{26}$/.test(env.PADDLE_PRICE_EXTRA??"")&&env.PADDLE_PRICE_EXTRA!==env.PADDLE_PRICE_PRO;
}
export function extraCheckoutOpen(env:Env){
 return checkoutOpen(env)&&extraConfigured(env)&&env.PADDLE_PRICE_EXTRA!==env.PADDLE_PRICE_PLUS&&env.PADDLE_EXTRA_CHECKOUT_ENABLED==="true";
}
function proof(env:Env,user:string,price=env.PADDLE_PRICE_PRO){
 return createHmac("sha256",env.PADDLE_BINDING_SECRET!).update(["paddle-live",user,price].join("|")).digest("hex");
}
function owner(env:Env,data:Row,price=env.PADDLE_PRICE_PRO){
 const custom=asRow(data.custom_data);
 const user=String(custom.nexus_account),sig=String(custom.nexus_proof);
 if(!uuid.test(user)||!/^([0-9a-f]{64})$/.test(sig)||!timingSafeEqual(Buffer.from(sig),Buffer.from(proof(env,user,price))))return null;
 return user;
}
type Subscription="pro"|"plus";
function plusConfigured(env:Env){
 return /^pri_[a-z0-9]{26}$/.test(env.PADDLE_PRICE_PLUS??"")&&
  env.PADDLE_PRICE_PLUS!==env.PADDLE_PRICE_PRO&&env.PADDLE_PRICE_PLUS!==env.PADDLE_PRICE_EXTRA;
}
export function plusCheckoutOpen(env:Env){
 return checkoutOpen(env)&&plusConfigured(env)&&env.PADDLE_PLUS_CHECKOUT_ENABLED==="true";
}
// Only return names of missing prerequisites. Never serialize configuration.
export function paddlePrerequisites(env:Env){
 const missing:string[]=[];
 if(env.NEXUS_BILLING_MODE!=="live")missing.push("NEXUS_BILLING_MODE");
 if(env.NEXT_PUBLIC_PADDLE_ENVIRONMENT!=="production")missing.push("NEXT_PUBLIC_PADDLE_ENVIRONMENT");
 if(!env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN?.startsWith("live_"))missing.push("NEXT_PUBLIC_PADDLE_CLIENT_TOKEN");
 if(!env.PADDLE_API_KEY?.trim())missing.push("PADDLE_API_KEY");
 if(!env.PADDLE_WEBHOOK_SECRET?.trim())missing.push("PADDLE_WEBHOOK_SECRET");
 if((env.PADDLE_BINDING_SECRET?.length??0)<32)missing.push("PADDLE_BINDING_SECRET");
 if(!/^pri_[a-z0-9]{26}$/.test(env.PADDLE_PRICE_PRO??""))missing.push("PADDLE_PRICE_PRO");
 return missing;
}
function priceId(env:Env,offer:Subscription){
 return offer==="plus"?env.PADDLE_PRICE_PLUS:env.PADDLE_PRICE_PRO;
}
// A signed historical Pro purchase has no offer marker. Never interpret an
// unknown marker as Pro. Keep cancellation/refund handling independent of sales.
function subscriptionOwner(env:Env,data:Row):{user:string;offer:Subscription}|null{
 const marker=asRow(data.custom_data).nexus_offer;
 const offer=marker===undefined?"pro":marker;
 if(offer!=="pro"&&(offer!=="plus"||!plusConfigured(env)))return null;
 const user=owner(env,data,priceId(env,offer));
 return user?{user,offer}:null;
}
function proPrice(env:Env,p:Row,offer:Subscription){
 const cycle=asRow(p.billing_cycle),unit=asRow(p.unit_price);
 return p.id===priceId(env,offer)&&cycle.interval==="month"&&cycle.frequency===1&&
  unit.currency_code==="TRY"&&money(unit.amount)===offers[offer].price*100;
}
async function api(env:Env,path:string,send:typeof fetch,body?:Row){
 if(!livePaddle(env))throw Error("Paddle disabled");
 const response=await send("https://api.paddle.com/"+path,{
  method:body?"POST":"GET",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(3500),
  headers:{Authorization:"Bearer "+env.PADDLE_API_KEY,"Content-Type":"application/json","Paddle-Version":"1"},
  body:body?JSON.stringify(body):undefined
 });
 if(!response.ok)throw Error("Paddle unavailable");
 return asRow((await response.json()).data);
}

function fixedPrice(price:Row){
 return price.status==="active"&&price.trial_period==null&&
  (price.unit_price_overrides==null||(Array.isArray(price.unit_price_overrides)&&price.unit_price_overrides.length===0));
}
function extraPrice(env:Env,p:Row){
 const unit=asRow(p.unit_price);
 return extraConfigured(env)&&p.id===env.PADDLE_PRICE_EXTRA&&p.billing_cycle===null&&p.trial_period==null&&
  unit.currency_code==="TRY"&&money(unit.amount)===offers.extra.price*100;
}
function extraOwner(env:Env,t:Row){
 const line=Array.isArray(t.items)&&t.items.length===1?asRow(t.items[0]):{};
 if(asRow(t.custom_data).nexus_offer!=="extra"||t.origin!=="api"||t.subscription_id!=null||t.discount_id!=null||
    line.quantity!==1||line.proration||!extraPrice(env,asRow(line.price))||t.currency_code!=="TRY"||
    money(asRow(asRow(t.details).totals).total)!==offers.extra.price*100)return null;
 return owner(env,t,env.PADDLE_PRICE_EXTRA);
}
export async function startExtra(env:Env,user:string,send=fetch){
 if(!extraCheckoutOpen(env)||!uuid.test(user))throw Error("Checkout disabled");
 const price=await api(env,"prices/"+env.PADDLE_PRICE_EXTRA,send);
 if(!extraPrice(env,price)||!fixedPrice(price))throw Error("Price mismatch");
 const t=await api(env,"transactions",send,{items:[{price_id:price.id,quantity:1}],collection_mode:"automatic",
  custom_data:{nexus_account:user,nexus_offer:"extra",nexus_proof:proof(env,user,env.PADDLE_PRICE_EXTRA)}});
 if(!txn.test(String(t.id))||extraOwner(env,t)!==user)throw Error("Transaction mismatch");
 return Response.json({transactionId:t.id},{headers:{"Cache-Control":"private, no-store"}});
}

export async function startPro(env:Env,user:string,send=fetch,offer:Subscription="pro"){
 if(!checkoutOpen(env)||!uuid.test(user)||(offer==="plus"&&!plusCheckoutOpen(env)))throw Error("Checkout disabled");
 const price=await api(env,"prices/"+priceId(env,offer),send);
 if(!proPrice(env,price,offer)||!fixedPrice(price))throw Error("Price mismatch");
 const t=await api(env,"transactions",send,{items:[{price_id:price.id,quantity:1}],collection_mode:"automatic",
  custom_data:{nexus_account:user,nexus_offer:offer,nexus_proof:proof(env,user,priceId(env,offer))}});
 if(!txn.test(String(t.id))||subscriptionOwner(env,t)?.user!==user||subscriptionOwner(env,t)?.offer!==offer||t.currency_code!=="TRY"||
    t.discount_id!=null||money(asRow(asRow(t.details).totals).total)!==offers[offer].price*100||!Array.isArray(t.items)||t.items.length!==1||
    !proPrice(env,asRow(t.items[0].price),offer)||t.items[0].quantity!==1)throw Error("Transaction mismatch");
 return Response.json({transactionId:t.id},{headers:{"Cache-Control":"private, no-store"}});
}
export async function paddlePortal(env:Env,user:string,id:string,send=fetch){
 if(!sub.test(id))throw Error("Invalid subscription");
 const s=await api(env,"subscriptions/"+id,send);
 if(s.id!==id||subscriptionOwner(env,s)?.user!==user)throw Error("Account mismatch");
 const links=asRow(s.management_urls);
 const url=new URL(String(links.cancel??links.update_payment_method));
 if(url.origin!=="https://customer-portal.paddle.com"||!/^\/cpl_[a-z0-9]{26}\b/.test(url.pathname))throw Error("Unexpected portal");
 // Use the public portal login. Never relay a bearer link across accounts.
 return Response.json({url:url.origin+"/"+url.pathname.split("/")[1]},{headers:{"Cache-Control":"private, no-store"}});
}

export async function applyPaddleEvent(env:Env,event:Row,rpc:Rpc,send=fetch){
 if(!livePaddle(env))throw Error("Live billing disabled");
 const name=String(event.event_type),data=asRow(event.data);
 let t:Row|undefined;
 const adjustment=name==="adjustment.created"||name==="adjustment.updated";
 if(adjustment||name==="transaction.completed"){
  if(adjustment&&(!["refund","chargeback"].includes(String(data.action))||data.status!=="approved"))return;
  const id=String(adjustment?data.transaction_id:data.id);
  if(!txn.test(id))throw Error("Invalid transaction");
  t=await api(env,"transactions/"+id,send);
  if(t.id!==id||t.status!=="completed")throw Error("Transaction pending");
  if(asRow(t.custom_data).nexus_offer==="extra"){
   // Keep processing completed purchases and refunds while new checkouts are disabled.
   const user=extraOwner(env,t);
   if(!user||!Number.isFinite(time(t.created_at)))throw Error("Invalid extra credit transaction");
   const details=asRow(t.details),total=offers.extra.price*100;
   const net=details.adjusted_totals==null?total:money(asRow(details.adjusted_totals).total);
   if(!(net>=0&&net<=total)||adjustment&&net===total)throw Error("Awaiting adjusted totals");
   await rpc("nexus_billing_mode",{p_mode:"live"});
   await rpc("nexus_billing_grant",{p_source:"paddle/"+id,p_user:user,p_sub:null,p_start:t.created_at,
    p_amount:Math.floor(offers.extra.allowance*net/total),p_refund:net===0});
   return;
  }
  if(!subscriptionOwner(env,t))return;
  if(!["api","subscription_recurring"].includes(String(t.origin)))return;
 }else if(!name.startsWith("subscription."))return;
 const id=String(t?t.subscription_id:data.id);
 if(!sub.test(id))throw Error("Invalid subscription");
 // Always read current state. A delayed activation must not undo cancellation.
 const s=await api(env,"subscriptions/"+id,send);
 const binding=subscriptionOwner(env,s);
 if(!binding&&!t)return;
 const transaction=t&&subscriptionOwner(env,t);
 if(!binding||s.id!==id||!Number.isFinite(time(s.updated_at))||
   t&&(binding.user!==transaction?.user||binding.offer!==transaction.offer||t.customer_id!==s.customer_id))
  throw Error("Invalid subscription binding");
 const {user,offer}=binding;
 const period=asRow(s.current_billing_period);
 const items=Array.isArray(s.items)?s.items:[];
 const eligible=s.status==="active"&&items.length===1&&items[0].quantity===1&&
  proPrice(env,asRow(items[0].price),offer)&&Number.isFinite(time(period.ends_at));
 const status=eligible?"active":s.status==="canceled"?"expired":"inactive";
 await rpc("nexus_billing_mode",{p_mode:"live"});
 await rpc("nexus_billing_subscription",{p_id:id,p_user:user,p_offer:offer,p_status:status,
  p_updated:s.updated_at,p_end:eligible?period.ends_at:null});
 if(!t)return;
 const line=Array.isArray(t.items)&&t.items.length===1?t.items[0]:null;
 if(!line||line.quantity!==1||line.proration||!proPrice(env,asRow(line.price),offer)||t.currency_code!=="TRY")return;
 const details=asRow(t.details),total=money(asRow(details.totals).total);
 const net=details.adjusted_totals==null?total:money(asRow(details.adjusted_totals).total);
 if(!(total>=offers[offer].price*100&&net>=0&&net<=total)||adjustment&&net===total)throw Error("Awaiting adjusted totals");
 const start=asRow(t.billing_period).starts_at??(t.origin==="api"?t.created_at:undefined);
 if(!Number.isFinite(time(start)))throw Error("Missing paid period");
 // The existing RPC applies the minimum amount by transaction, even on retry.
 await rpc("nexus_billing_grant",{p_source:"paddle/"+t.id,p_user:user,p_sub:id,p_start:start,
  p_amount:Number(BigInt(offers[offer].allowance)*BigInt(net)/BigInt(total)),p_refund:net===0});
}
