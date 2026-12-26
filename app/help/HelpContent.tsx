"use client";
import {DocumentLink} from "../../components/DocumentLink";
import {useInterfaceLanguage,LanguageSwitch} from "../../components/InterfaceLanguage";
// Public and authentication routes cross fresh document CSP nonce boundaries.
import {NexusWordmark} from "../../components/NexusBrand";
import {ArrowLeft,HelpCircle} from "lucide-react";
import {SupportCenter} from "../../components/SupportCenter";
import {offers} from "../../lib/billing/offers";
import "../plans/plans.css";
const usd=(n:number)=>(n/1e6).toLocaleString("tr-TR",{maximumFractionDigits:4});
const groups=[
 {title:"Hesap ve sohbet",items:[
  ["NEXUS Auto nedir?","Auto, uygun ücretsiz modeller arasından seçim yapar. Ücretli modele kendiliğinden geçmez. Kullanım günlük kota ve sağlayıcı kapasitesine bağlıdır."],
  ["Yanıt alamıyorum. Ne yapabilirim?","Yeni bir sohbet açmayı veya başka bir kullanılabilir ücretsiz modeli seçmeyi dene. Kota veya sağlayıcı limiti bildiriliyorsa sistemde gösterilen açıklamaya göre hareket et."],
  ["Hafıza ayarlarını nasıl yönetirim?","Sohbet ekranındaki hesap menüsünden ayarları aç. Hafıza ve geçmişi hatırlama tercihlerini kontrol et."]
 ]},
 {title:"Üyelik ve kredi",items:[
  ["Pro ve Pro Plus arasındaki fark nedir?",`Pro, ${offers.pro.price} TL/ay karşılığında ${usd(offers.pro.allowance)} USD model kullanım hakkı; Pro Plus, ${offers.plus.price} TL/ay karşılığında ${usd(offers.plus.allowance)} USD kullanım hakkı sunacak şekilde tanımlanmıştır. Güncel kullanılabilirliği üyelik planları sayfasından kontrol et.`],
  ["Kullanım hakkı nasıl azalır?","Ücretli modelin giriş ve çıkış tokenleri kullanım maliyetini belirler. Günlük istek ve bütçe sınırları ayrıca geçerlidir. Sabit mesaj sayısı garanti edilmez."],
  ["Hediye üyeliği aldım, modeli açamıyorum.","Hediyenin süresi ve kullanım bütçesi, günlük kotan ve modelin kullanılabilirliği önemlidir. Hesabına yeniden giriş yaparak model listesini yenile. Hediye, ücretli fatura veya yönetici yetkisi oluşturmaz."],
  ["Abonelik ve faturalarımı nereden yönetirim?","Üyelik planları sayfasında, yapılandırılmış ödeme ortamında mevcut aboneliğin için sağlayıcının müşteri portalını açabilirsin. İptal, fatura ve ödeme durumunu bu portalda kontrol et."]
 ]},
 {title:"Güvenlik ve destek",items:[
  ["Destek için hangi bilgileri paylaşmalıyım?","Hata mesajını, işlemin gerçekleştiği zamanı ve varsa ilgili sayfayı not et. Parola, API anahtarı, kart bilgisi veya özel sohbet içeriği paylaşma."],
  ["Doğrudan destek talebi gönderebilir miyim?","Hesabınla destek talebi oluşturabilir, inceleme durumunu ve yetkili yöneticinin yanıtını takip edebilirsin. Yanıtlar otomatik oluşturulmaz."]
 ]}
];
export function HelpContent(){
 const {t,language}=useInterfaceLanguage();
 return <main className="plans-page"><div className="plans-inner" style={{maxWidth:900}}>
  <header className="plans-top"><DocumentLink href="/" className="plans-brand"><NexusWordmark size={34}/></DocumentLink><LanguageSwitch/><a href="/plans" className="plans-back"><ArrowLeft size={16}/> {t("Üyelik planları")}</a></header>
  <section className="plans-hero" style={{padding:"32px 0"}}><p className="plans-kicker"><HelpCircle size={18}/> NEXUS · HELP CENTER 2.0</p><h1 className="plans-headline" style={{fontSize:"clamp(32px,6vw,52px)"}}>{t("Yardım merkezi")}</h1><p>{t("Hesap, model kullanımı ve üyelik hakkında sık sorulan sorular.")}</p></section>
  <nav aria-label={t("Yardım merkezi işlemleri")} style={{display:"flex",flexWrap:"wrap",gap:12,marginBottom:24}}><a className="plans-action plans-primary" href="#support-tickets">{t("Destek talebi oluştur / taleplerim")}</a><a className="plans-action plans-secondary" href="#faq">{t("Sık sorulan sorular")}</a></nav>
  <div id="faq"/>
  {groups.map(group=><section key={group.title} className="plans-faq"><h2>{t(group.title)}</h2>{group.items.map(([q,a])=><details key={q}><summary>{t(q)}</summary><p>{language==="en"&&q==="Pro ve Pro Plus arasındaki fark nedir?"?`Pro is configured to offer ${usd(offers.pro.allowance)} USD in model usage for ${offers.pro.price} TL/month; Pro Plus offers ${usd(offers.plus.allowance)} USD for ${offers.plus.price} TL/month. Check current availability on the plans page.`:t(a)}</p></details>)}</section>)}
  <SupportCenter/>
  <footer className="plans-footer"><DocumentLink href="/">{t("NEXUS sohbet")}</DocumentLink> · <a href="/plans">{t("Planlar ve kullanım hakları")}</a></footer>
 </div></main>;
}
