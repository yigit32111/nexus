import {createHmac,timingSafeEqual} from "node:crypto";
import {readRawBody} from "../core/raw-request-body.ts";

type Settings={
 [key:string]:string|undefined;
 NEXT_PUBLIC_PADDLE_ENVIRONMENT?:string;NEXT_PUBLIC_PADDLE_CLIENT_TOKEN?:string;
 NEXT_PUBLIC_PADDLE_PRICE_ID?:string;PADDLE_WEBHOOK_SECRET?:string;PADDLE_API_KEY?:string;
};
const transaction=/^txn_[a-z0-9]{26}$/;
export function sandboxReady(env:Settings){
 return env.NEXT_PUBLIC_PADDLE_ENVIRONMENT==="sandbox"&&
  !!env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN?.startsWith("test_")&&
  /^pri_[a-z0-9]{26}$/.test(env.NEXT_PUBLIC_PADDLE_PRICE_ID??"")&&
  !!env.PADDLE_API_KEY?.trim()&&!!env.PADDLE_WEBHOOK_SECRET?.trim();
}

export async function sandboxCheckout(env:Settings,account:string,id:string|null,send=fetch){
 if(!sandboxReady(env))return Response.json({error:"Paddle Sandbox ayarları eksik veya geçersiz."},{status:503});
 if(id!==null&&!transaction.test(id))return new Response(null,{status:400});
 const price=env.NEXT_PUBLIC_PADDLE_PRICE_ID;
 const binding=createHmac("sha256",env.PADDLE_WEBHOOK_SECRET!).update("nexus-sandbox:"+account).digest("hex");
 try{
  const res=await send("https://sandbox-api.paddle.com/transactions"+(id?"/"+id:""),{
   method:id?"GET":"POST",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000),
   headers:{Authorization:"Bearer "+env.PADDLE_API_KEY,"Content-Type":"application/json","Paddle-Version":"1"},
   body:id?undefined:JSON.stringify({items:[{price_id:price,quantity:1}],collection_mode:"automatic",
    custom_data:{nexus_sandbox:binding}})
  });
  const payload=await res.json();
  if(!res.ok){
   const code=payload?.error?.code;
   if(typeof code==="string"&&/^[a-z0-9_]{1,90}$/.test(code))console.warn("Paddle sandbox",res.status,code);
   throw Error("provider");
  }
  const data=payload?.data;
  if(!transaction.test(data?.id)||id&&id!==data.id||data.custom_data?.nexus_sandbox!==binding||
     data.items?.length!==1||data.items[0].price?.id!==price||data.items[0].quantity!==1)
    throw Error("mismatch");
  return Response.json({transactionId:data.id,completed:data.status==="completed"},
   {headers:{"Cache-Control":"private, no-store"}});
 }catch{
  return Response.json({error:"Paddle test işlemi doğrulanamadı. Sandbox anahtarını, fiyatı ve varsayılan ödeme bağlantısını kontrol et."},{status:502});
 }
}

export async function sandboxWebhook(req:Request,env:Settings,now=Date.now()){
 if(env.NEXT_PUBLIC_PADDLE_ENVIRONMENT!=="sandbox")return new Response(null,{status:503});
 return verifiedWebhook(req,env,async event=>{
  console.info("Paddle sandbox verified",event.event_type,event.event_id);
 },now);
}

export async function verifiedWebhook(req:Request,env:Settings,apply:(event:Record<string,unknown>)=>Promise<void>,now=Date.now()){
 if(!env.PADDLE_WEBHOOK_SECRET?.trim())return new Response(null,{status:503});
 const parts=(req.headers.get("paddle-signature")??"").split(";").map(p=>p.trim());
 const timestamps=parts.filter(p=>/^ts=\d{10}$/.test(p));
 const ts=timestamps[0]?.slice(3);
 if(timestamps.length!==1||Math.abs(Math.floor(now/1000)-Number(ts))>5)return new Response(null,{status:403});
 const raw=await readRawBody(req,256000,4000);
 if(!raw.ok)return new Response(null,{status:raw.status});
 const digest=createHmac("sha256",env.PADDLE_WEBHOOK_SECRET).update(ts+":").update(raw.bytes).digest();
 if(!parts.some(p=>/^h1=[0-9a-f]{64}$/.test(p)&&timingSafeEqual(digest,Buffer.from(p.slice(3),"hex"))))
  return new Response(null,{status:403});
 try{
  const event=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(raw.bytes));
  if(!/^evt_[a-z0-9]{26}$/.test(event?.event_id)||typeof event.event_type!=="string"||
     !/^[a-z_]+\.[a-z_]+$/.test(event.event_type))return new Response(null,{status:400});
  try{await apply(event);}catch{return new Response(null,{status:503});}
  return new Response(null,{status:200});
 }catch{return new Response(null,{status:400});}
}
