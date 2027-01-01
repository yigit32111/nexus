import type {LaunchCheck} from "./commercial-readiness.ts";
import {offers,offerIds,priceText} from "./offers.ts";
import {checkoutOpen,extraCheckoutOpen,plusCheckoutOpen,paddlePrerequisites} from "./paddle-pro.ts";

// The owner report is advisory. No order, customer or provider API access.
export function paddleChecks(env:Record<string,string|undefined>,available:boolean|undefined):LaunchCheck[]{
 if(env.NEXT_PUBLIC_PADDLE_ENVIRONMENT!=="production")return [];
 const missing=paddlePrerequisites(env);
 const checks:LaunchCheck[]=[{
  id:"paddle-config",label:"Paddle canlı ortamı",state:missing.length?"blocked":"pass",
  detail:missing.length?"Eksik veya geçersiz ayarlar · "+missing.join(", "):"Sunucu ayarları mevcut. Anahtarlar ve webhook teslimatı sağlayıcıda sınanmadı.",
 }];
 const gates={pro:checkoutOpen,plus:plusCheckoutOpen,extra:extraCheckoutOpen};
 const switches={pro:"PADDLE_CHECKOUT_ENABLED",plus:"PADDLE_PLUS_CHECKOUT_ENABLED",extra:"PADDLE_EXTRA_CHECKOUT_ENABLED"};
 for(const id of offerIds){
  const open=gates[id](env);
  const flag=env.PADDLE_CHECKOUT_ENABLED!=="true"?switches.pro:switches[id];
  const detail=missing.length?"Önce Paddle canlı ortamı ayarlarını kontrol edin.":
   env[flag]!=="true"?flag+" kapalı.":
   !open?"PADDLE_PRICE_"+id.toUpperCase()+" geçersiz veya başka bir ürünle aynı.":
   available===undefined?"Ödeme hizmeti doğrulanamadı.":
   !available?"Satış için ortam, kota ve model kataloğu kontrollerini inceleyin.":
   "Yapılandırma uygun. Sağlayıcı fiyatı ve gerçek ödeme henüz doğrulanmadı.";
  checks.push({id:"paddle-"+id,label:offers[id].name+" · "+priceText(id),
   state:!open?"blocked":available===undefined?"unknown":available?"pass":"blocked",detail});
 }
 return checks;
}
