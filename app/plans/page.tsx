import Link from "next/link";
import {NexusWordmark} from "../../components/NexusBrand";
import {ArrowLeft, Check, ShieldCheck, Wallet} from "lucide-react";
import {BillingButton} from "../../components/ProPaymentPreview";
import {createAdminClient} from "../../utils/supabase/admin";
import {balance,billingAvailability} from "../../lib/billing/server";
import {offers,offerIds} from "../../lib/billing/offers";
import {createClient} from "../../utils/supabase/server";
import {isCoreAdminId} from "../../lib/core/permissions";
import "./plans.css";

export const dynamic="force-dynamic";
export const metadata={title:"NEXUS — Üyelik planları"};
const dollars=(n:number)=>(n/1e6).toLocaleString("tr-TR",{maximumFractionDigits:4});

function PassFooter({code,period}:{code:string;period:string}){
 return <div className="pass-footer"><div className="pass-barcode" aria-hidden="true"/><div><span>NEXUS · {code}</span><span>{period}</span></div></div>;
}
function Features({items}:{items:string[]}){
 return <ul className="pass-features">{items.map(item=><li key={item}><Check size={18} aria-hidden="true"/><span>{item}</span></li>)}</ul>;
}
export default async function PlansPage(){
 const {mode, paymentsEnabled}=await billingAvailability();
 const {data:{user}}=await (await createClient()).auth.getUser();
 const adminPro=Boolean(user && isCoreAdminId(user.id));
 const wallet=user && mode?await balance(user.id).catch(() => null):null;
 const recent=user && wallet?await createAdminClient().from("nexus_billing_holds").select("id,model,created_at,amount,actual").eq("user_id",user.id).order("created_at",{ascending:false}).limit(10):null;
 return <main className="plans-page"><div className="plans-inner">
  <header className="plans-top"><Link href="/" className="plans-brand"><NexusWordmark size={34}/></Link><Link href="/" className="plans-back"><ArrowLeft size={16}/> Sohbete dön</Link></header>
  <section className="plans-hero">
    <p className="plans-kicker">NEXUS · MEMBERSHIP</p>
    <h1>Üyelik planları</h1>
    <p className="plans-headline">Bir üyelik.<br/>Birçok güçlü model.</p>
    <p className="plans-intro">Ücretsiz NEXUS Auto ile başla. Pro ile seçili ücretli modelleri kullan, kullanımını takip et ve ihtiyacına uygun kredi bütçesini seç.</p>
    {!paymentsEnabled && <p className="plans-state" role="status"><ShieldCheck size={18}/> Ödemeler henüz açılmadı.</p>}
    {mode==="test" && <p className="plans-state">Test ortamı · Gerçek tahsilat ve ücretli model çağrıları kapalı.</p>}
  </section>
  {user && (mode || adminPro) && <section className="plans-notice"><h2>Hesabım</h2>
    {adminPro && <p>Pro · Yönetici erişimi. Ücretli modeller günlük kullanım kotasına bağlıdır.</p>}
    {wallet ? <div className="plans-balances"><div><small>Aylık kalan</small><strong>{dollars(wallet.monthly)} USD</strong></div><div><small>Ek bakiye</small><strong>{dollars(wallet.extra)} USD</strong></div><div><small>Bekleyen kullanım</small><strong>{dollars(wallet.pending)} USD</strong></div></div>
      : mode && <p role="status">Hesap bakiyesi şu anda doğrulanamıyor.</p>}
    {mode && <BillingButton offer="portal" enabled label="Aboneliği, faturaları ve iptali yönet"/>}
    {!!recent?.data?.length && <details><summary>Son ücretli kullanımlar</summary><ul>{recent.data.map(row=><li key={row.id}>{new Date(row.created_at).toLocaleDateString("tr-TR",{timeZone:"Europe/Istanbul"})} · {row.model} · {row.actual===null?"Bekliyor":dollars(Math.min(row.amount,row.actual))+" USD"}</li>)}</ul></details>}</section>}
  <section className="plans-grid" aria-label="Üyelik seçenekleri">
    <article className="plans-card" aria-labelledby="free-title">
      <div className="pass-header"><span>NEXUS · ÜYELİK KARTI</span><span>NX-FR</span></div>
      <div className="pass-main"><h2 id="free-title">Free</h2><p>Günlük sohbet ve temel AI araçları.</p>
        <div className="plans-price">0 <small>TL</small><span>/ ay</span></div>
        <div className="pass-value"><span className="pass-amount">Auto</span><p>Günlük ücretsiz model kotası dahilinde.</p></div>
        <div className="pass-detail">Ücretsiz modeller · Abonelik gerekmez</div>
      </div>
      <div className="pass-benefits"><Features items={["NEXUS Auto ve ücretsiz modeller","Sohbet ve Gems asistanları","Workspace araçları","Günlük kullanım kotası"]}/><Link href="/" className="plans-action plans-secondary">Auto ile sohbet et</Link><p className="pass-note">Ücretli model kullanım hakkı dahil değildir.</p></div>
      <PassFooter code="FREE" period="ÜCRETSİZ"/>
    </article>
    {offerIds.filter(id=>id!=="extra").map(id=>{
      const o=offers[id]; const plus=id==="plus";
      return <article className={plus?"plans-card":"plans-card plans-pro"} key={id} aria-labelledby={id+"-title"}>
        {!plus && <span className="pass-highlight">PRO ÜYELİK</span>}
        <div className="pass-header"><span>NEXUS · ÜYELİK KARTI</span><span>{plus?"NX-PP":"NX-PR"}</span></div>
        <div className="pass-main">
          <h2 id={id+"-title"}>{o.name}</h2><p>{plus?"Daha geniş aylık kullanım bütçesi.":"Seçili ücretli AI modellerine erişim."}</p>
          <div className="plans-price">{o.price} <small>TL</small><span>/ ay</span></div>
          <div className="pass-value"><span className="pass-amount">{dollars(o.allowance)} USD</span><p>Aylık model kullanım hakkı</p></div>
          <div className="pass-detail">Kullanım, seçilen modelin giriş ve çıkış token ücretlerine göre hesaplanır.</div>
        </div>
        <div className="pass-benefits">
          <Features items={["Mevcut Free özellikleri","Seçili ücretli modellere erişim","Kullanım ve model maliyeti analitiği","Aylık otomatik yenilenen kullanım hakkı", "Etkin abonelikle ek kredi seçeneği"]}/>
          <BillingButton offer={id} enabled={paymentsEnabled && (!adminPro && (!user || (wallet !== null && !wallet.pro)))} label={plus?"Pro Plus üyeliği":"Pro üyeliği"}/>
          <p className="pass-note">Dönem sonunda kullanılmayan aylık hak sona erer. Mevcut aboneliğini hesap bölümünden yönetebilirsin.</p>
        </div>
        <PassFooter code={plus?"PRO PLUS":"PRO"} period="AYLIK"/>
      </article>;
    })}
  </section>
  <section className="plans-extra" aria-labelledby="extra-title">
    <div className="extra-icon"><Wallet size={24}/></div>
    <div className="extra-copy"><p className="plans-kicker">EK KULLANIM</p><h2 id="extra-title">{offers.extra.name}</h2><p>{dollars(offers.extra.allowance)} USD model kullanım hakkı. Etkin üyelikte, yalnızca seçtiğinde kullanılır.</p></div>
    <div className="extra-action"><div className="plans-price">{offers.extra.price} <small>TL</small><span>tek sefer</span></div><BillingButton offer="extra" enabled={paymentsEnabled && Boolean(wallet?.pro)} label="Ek kredi"/></div>
  </section>
  <section className="plans-faq" aria-label="Üyelik hakkında">
    <h2>Üyelik hakkında</h2>
    <details><summary>Kullanım hakkı nasıl hesaplanır?</summary><p>Ücretli modellerde giriş ve yanıt uzunluğu harcanan bakiyeyi belirler. Auto, Pro bakiyesini kullanmaz. Sabit mesaj sayısı garanti edilmez.</p></details>
    <details><summary>Aylık hakkım yenileniyor mu?</summary><p>Abonelik aylık otomatik yenilenir. Dönem sonunda kullanılmayan aylık hak sona erer.</p></details>
    <details><summary>Üyeliğimi nasıl yönetebilirim?</summary><p>Üyelik etkin olduğunda hesap bölümündeki abonelik yönetiminden faturalarına ve iptal seçeneklerine erişebilirsin.</p></details>
  </section>
  <footer className="plans-footer"><ShieldCheck size={16}/> NEXUS AI · Üyelik ve kredi yönetimi · <Link href="/help">Yardım merkezi</Link></footer>
 </div></main>;
}
