import {DocumentLink} from "../../components/DocumentLink";
import {InterfaceText,LanguageSwitch} from "../../components/InterfaceLanguage";
// Public and authentication routes cross fresh document CSP nonce boundaries.
import {NexusWordmark} from "../../components/NexusBrand";
import {ArrowLeft, Check, ShieldCheck, Wallet} from "lucide-react";
import {BillingButton} from "../../components/ProPaymentPreview";
import {publicWallet} from "../../lib/core/usage-balance";
import {UsageMeters} from "../../components/UsageMeters";
import {balance,billingAvailability} from "../../lib/billing/server";
import {offers,offerIds,priceText} from "../../lib/billing/offers";
import {createClient} from "../../utils/supabase/server";
import {headers} from "next/headers";
import {livePaddle,plusCheckoutOpen,extraCheckoutOpen} from "../../lib/billing/paddle-pro";
import {PaddleCheckout} from "../../components/PaddleSandbox";
import {sandboxReady} from "../../lib/billing/paddle-sandbox";
import {isCoreOwnerId,isCoreAdminId} from "../../lib/core/permissions";
import "./plans.css";

export const dynamic="force-dynamic";
export const metadata={title:"NEXUS — Üyelik planları"};

function PassFooter({code,period}:{code:string;period:string}){
 return <div className="pass-footer"><div className="pass-barcode" aria-hidden="true"/><div><span>NEXUS · {code}</span><span><InterfaceText text={period}/></span></div></div>;
}
function Features({items}:{items:string[]}){
 return <ul className="pass-features">{items.map(item=><li key={item}><Check size={18} aria-hidden="true"/><span><InterfaceText text={item}/></span></li>)}</ul>;
}
export default async function PlansPage(){
 const paddle=livePaddle(process.env);
 const {mode, paymentsEnabled}=await billingAvailability();
 const {data:{user}}=await (await createClient()).auth.getUser();
 const nonce=(await headers()).get("x-nonce")??"";
 const adminPro=Boolean(user && isCoreAdminId(user.id));
 const wallet=user?await balance(user.id).catch(() => null):null;
 return <main className="plans-page"><div className="plans-inner">
  <header className="plans-top"><DocumentLink href="/" className="plans-brand"><NexusWordmark size={34}/></DocumentLink><LanguageSwitch/><DocumentLink href="/" className="plans-back"><ArrowLeft size={16}/> <InterfaceText text="Sohbete dön"/></DocumentLink></header>
  <section className="plans-hero">
    <p className="plans-kicker">NEXUS · MEMBERSHIP</p>
    <h1><InterfaceText text="Üyelik planları"/></h1>
    <p className="plans-headline"><InterfaceText text="Bir üyelik."/><br/><InterfaceText text="Birçok güçlü model."/></p>
    <p className="plans-intro"><InterfaceText text="Ücretsiz NEXUS Auto ile başla. Seçili ücretli modelleri Pro üyeliğiyle veya tek seferlik ek krediyle kullan."/></p>
    {!paymentsEnabled && <p className="plans-state" role="status"><ShieldCheck size={18}/> <InterfaceText text="Ödemeler henüz açılmadı."/></p>}
    {mode==="test" && <p className="plans-state"><InterfaceText text="Test ortamı · Gerçek tahsilat ve ücretli model çağrıları kapalı."/></p>}
  </section>
  {process.env.NEXT_PUBLIC_PADDLE_ENVIRONMENT==="sandbox" && user && isCoreOwnerId(user.id) && <section className="plans-notice">
   <h2>Paddle Sandbox</h2>
   <p>Yalnızca yönetici testi. Gerçek ödeme alınmaz ve üyelik ya da kredi tanımlanmaz.</p>
   {sandboxReady(process.env)?<PaddleCheckout nonce={nonce} token={process.env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN!}/>:<p>Sandbox ayarlarını, test istemci anahtarını ve fiyat kimliğini kontrol et.</p>}
  </section>}
  {user && <section className="plans-notice"><h2><InterfaceText text="Hesabım"/></h2>
    {adminPro && <p><InterfaceText text="Pro · Yönetici erişimi. Ücretli modeller günlük kullanım kotasına bağlıdır."/></p>}
    {wallet ? <UsageMeters wallet={publicWallet(wallet,isCoreOwnerId(user.id))}/>
      : mode && <p role="status"><InterfaceText text="Hesap bakiyesi şu anda doğrulanamıyor."/></p>}
    {mode && <BillingButton offer="portal" enabled label="Aboneliği, faturaları ve iptali yönet"/>}
  </section>}
  <section className="plans-grid" aria-label="Üyelik seçenekleri">
    <article className="plans-card" aria-labelledby="free-title">
      <div className="pass-header"><span><InterfaceText text="NEXUS · ÜYELİK KARTI"/></span><span>NX-FR</span></div>
      <div className="pass-main"><h2 id="free-title">Free</h2><p><InterfaceText text="Günlük sohbet ve temel AI araçları."/></p>
        <div className="plans-price">$0<span><InterfaceText text="/ ay"/></span></div>
        <div className="pass-value"><span className="pass-amount">Auto</span><p><InterfaceText text="Günlük ücretsiz model kotası dahilinde."/></p></div>
        <div className="pass-detail"><InterfaceText text="Ücretsiz modeller · Abonelik gerekmez"/></div>
      </div>
      <div className="pass-benefits"><Features items={["NEXUS Auto ve ücretsiz modeller","Sohbet ve Gems asistanları","5 saatlik ve haftalık limitler","Günlük kullanım kotası","Aboneliksiz ek kredi seçeneği"]}/><DocumentLink href="/" className="plans-action plans-secondary"><InterfaceText text="Auto ile sohbet et"/></DocumentLink><p className="pass-note"><InterfaceText text="Ücretli model kullanım hakkı dahil değildir."/></p></div>
      <PassFooter code="FREE" period="ÜCRETSİZ"/>
    </article>
    {offerIds.filter(id=>id!=="extra").map(id=>{
      const o=offers[id]; const plus=id==="plus";
      return <article className={plus?"plans-card":"plans-card plans-pro"} key={id} aria-labelledby={id+"-title"}>
        {!plus && <span className="pass-highlight"><InterfaceText text="PRO ÜYELİK"/></span>}
        <div className="pass-header"><span><InterfaceText text="NEXUS · ÜYELİK KARTI"/></span><span>{plus?"NX-PP":"NX-PR"}</span></div>
        <div className="pass-main">
          <h2 id={id+"-title"}>{o.name}</h2><p><InterfaceText text={plus?"Pro’nun 2,5 katı aylık model kullanım hakkı.":"Seçili ücretli AI modellerine erişim."}/></p>
          <div className="plans-price">{priceText(id)}<span><InterfaceText text="/ ay"/></span></div>
          <div className="pass-value"><span className="pass-amount">{plus?"2,5×":"1×"}</span><p><InterfaceText text="Aylık model kullanım hakkı"/></p></div>
          <div className="pass-detail"><InterfaceText text="Kullanım, seçilen modelin giriş ve çıkış token ücretlerine göre hesaplanır."/></div>
        </div>
        <div className="pass-benefits">
          <Features items={["Mevcut Free özellikleri","Seçili ücretli modellere erişim","Kullanım ve model maliyeti analitiği","Aylık otomatik yenilenen kullanım hakkı", "İsteğe bağlı ek kredi"]}/>
          {paddle && (!plus||plusCheckoutOpen(process.env)) && paymentsEnabled && user && wallet && !wallet.pro && !adminPro
           ? <PaddleCheckout live plus={plus} nonce={nonce} token={process.env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN!}/>
           : <BillingButton offer={id} enabled={(!paddle||!plus||plusCheckoutOpen(process.env)) && paymentsEnabled && (!adminPro && (!user || (wallet !== null && !wallet.pro)))} label={plus?"Pro Plus üyeliği":"Pro üyeliği"}/>}
          <p className="pass-note"><InterfaceText text="Dönem sonunda kullanılmayan aylık hak sona erer. Mevcut aboneliğini hesap bölümünden yönetebilirsin."/></p>
        </div>
        <PassFooter code={plus?"PRO PLUS":"PRO"} period="AYLIK"/>
      </article>;
    })}
  </section>
  <section className="plans-extra" aria-labelledby="extra-title">
    <div className="extra-icon"><Wallet size={24}/></div>
    <div className="extra-copy"><p className="plans-kicker"><InterfaceText text="EK KULLANIM"/></p><h2 id="extra-title"><InterfaceText text={offers.extra.name}/></h2><p><InterfaceText text="Pro aylık hakkının %75’i kadar ek kullanım. Tüm planlarda geçerlidir. Abonelik başlatmaz. Yalnızca sohbette onayladığında kullanılır."/></p></div>
    <div className="extra-action"><div className="plans-price">{priceText("extra")}<span><InterfaceText text="tek sefer"/></span></div>{paddle&&paymentsEnabled&&user&&wallet&&extraCheckoutOpen(process.env)
      ? <PaddleCheckout live extra nonce={nonce} token={process.env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN!}/>
      : <BillingButton offer="extra" enabled={!paddle && paymentsEnabled && Boolean(wallet)} label="Ek kredi"/>}</div>
  </section>
  <section className="plans-faq" aria-label="Üyelik hakkında">
    <h2><InterfaceText text="Üyelik hakkında"/></h2>
    <details><summary><InterfaceText text="Kullanım hakkı nasıl hesaplanır?"/></summary><p><InterfaceText text="Son 5 saat ve 7 gün için sohbetin giriş ve yanıt tokenları sayılır. Planlama ve araştırma günlük istek kotasından ek hak kullanabilir. Ücretli modellerde aylık hakkın en fazla %2’si 5 saatte, %25’i 7 günde kullanılabilir. Auto bu hakkı harcamaz."/></p></details>
    <details><summary><InterfaceText text="Aylık hakkım yenileniyor mu?"/></summary><p><InterfaceText text="Abonelik aylık otomatik yenilenir. Dönem sonunda kullanılmayan aylık hak sona erer."/></p></details>
    <details><summary><InterfaceText text="Üyeliğimi nasıl yönetebilirim?"/></summary><p><InterfaceText text="Üyelik etkin olduğunda hesap bölümündeki abonelik yönetiminden faturalarına ve iptal seçeneklerine erişebilirsin."/></p></details>
  </section>
  <footer className="plans-footer"><ShieldCheck size={16}/> <InterfaceText text="NEXUS AI · Üyelik ve kredi yönetimi ·"/> <a href="/help"><InterfaceText text="Yardım merkezi"/></a></footer>
 </div></main>;
}
