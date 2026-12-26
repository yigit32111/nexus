import {createClient} from "../../../../utils/supabase/server";
import {createAdminClient} from "../../../../utils/supabase/admin";
import {billingAvailability, billingMode, balance, lemon, signature, variant, checkEnvironment} from "../../../../lib/billing/server";
import {offers, offerIds, type Offer} from "../../../../lib/billing/offers";
import {livePaddle,startPro,paddlePortal} from "../../../../lib/billing/paddle-pro";
import {sandboxCheckout} from "../../../../lib/billing/paddle-sandbox";
import {isCoreOwnerId,isCoreAdminId} from "../../../../lib/core/permissions";

export async function POST(req:Request) {
  const site=new URL(process.env.NEXT_PUBLIC_APP_URL || req.url).origin;
  if (req.headers.get("origin") !== site) return new Response(null,{status:403});
  const {data:{user},error:authError} = await (await createClient()).auth.getUser();
  if (authError || !user) return Response.json({error:"Önce hesabına giriş yap."},{status:401});
  const query=new URL(req.url).searchParams;
  if(query.get("offer")==="paddle-sandbox"){
    if(!isCoreOwnerId(user.id))return new Response(null,{status:403});
    return sandboxCheckout(process.env,user.id,query.get("transaction"));
  }
  const action = new URL(req.url).searchParams.get("offer") as Offer | "portal";
  if (action !== "portal" && !offerIds.includes(action)) return new Response(null,{status:400});
  if (action !== "portal" && action !== "extra" && isCoreAdminId(user.id)) {
    return Response.json({error:"Yönetici hesabında Pro erişimi etkin."},{status:409});
  }
  try {
    const mode = action === "portal" ? await billingMode() : await billingAvailability().then(
      billing => billing.paymentsEnabled ? billing.mode : null,
    );
    if (!mode) {
      return Response.json({error:"Ödeme henüz açılmadı."},{status:503});
    }
    const paddle=livePaddle(process.env);
    if(paddle&&action!=="portal"&&action!=="pro")return new Response(null,{status:400});
    const db = createAdminClient();
    const {data:subs,error} = await db.from("nexus_billing_subscriptions").select("id,status").eq("user_id",user.id).order("updated_at",{ascending:false});
    if(error) throw error;
    const sub = subs?.find(s=>!["expired"].includes(s.status));
    if(action === "portal") {
      const id = sub?.id ?? subs?.[0]?.id;
      if (!id) return Response.json({error:"Yönetilecek abonelik bulunamadı."},{status:404});
      if(paddle)return await paddlePortal(process.env,user.id,id);
      const s = await lemon("subscriptions/"+encodeURIComponent(id));
      const portal=new URL(s.attributes.urls.customer_portal);
      portal.search=""; // Provider verifies the billing email before opening its customer portal.
      return Response.json({url:portal.href});
    }
    if (sub && action !== "extra") return Response.json({error:"Mevcut aboneliğini üyelik panelinden yönet."},{status:409});
    if (action === "extra" && !(await balance(user.id)).pro) return Response.json({error:"Ek kredi için etkin Pro üyeliği gerekir."},{status:403});
    if(paddle){
      await checkEnvironment();
      const token=crypto.randomUUID();
      const {data:locked,error:lockError}=await db.rpc("nexus_billing_checkout_lock",{p_user:user.id,p_token:token});
      if(lockError)throw lockError;
      if(!locked)return Response.json({error:"Açık ödeme işlemini kontrol et. Yeni işlem için en fazla 16 dakika bekle."},{status:409});
      try{return await startPro(process.env,user.id);}
      catch(error){
        await db.from("nexus_billing_checkouts").delete().eq("user_id",user.id).eq("token",token);
        throw error;
      }
    }
    const store = process.env.LEMON_STORE_ID!, v = variant(action);
    const merchant=await lemon("stores/"+encodeURIComponent(store));
    if(merchant.attributes.currency!=="TRY") return Response.json({error:"Mağazanın TL fiyatlandırması yapılandırılmamış."},{status:503});
    await checkEnvironment();
    if(action!=="extra"){
      const {data:locked,error:lockError}=await db.rpc("nexus_billing_checkout_lock",{p_user:user.id,p_token:crypto.randomUUID()});
      if(lockError) throw lockError;
      if(!locked) return Response.json({error:"Açık bir ödeme işlemin var. İlk ödeme penceresini kullan veya 16 dakika sonra tekrar dene."},{status:409});
    }
    const result = await lemon("checkouts",{data:{type:"checkouts",attributes:{
      custom_price:offers[action].price*100,
      test_mode:mode === "test",
      expires_at:new Date(Date.now()+15*60_000).toISOString(),
      product_options:{enabled_variants:[Number(v)],redirect_url:new URL("/plans",site).href},
      checkout_options:{discount:false},
      checkout_data:{email:user.email, custom:{account:user.id,offer:action,proof:signature(["checkout",store,user.id,action].join("|"))}},
    },relationships:{store:{data:{type:"stores",id:store}},variant:{data:{type:"variants",id:v}}}}});
    return Response.json({url:result.attributes.url});
  } catch {return Response.json({error:"Ödeme servisine şu anda ulaşılamıyor."},{status:503});}
}
