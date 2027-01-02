"use client";
import {DocumentLink} from "../../components/DocumentLink";
import {useInterfaceLanguage,LanguageSwitch} from "../../components/InterfaceLanguage";
// Public and authentication routes cross fresh document CSP nonce boundaries.
import {NexusWordmark} from "../../components/NexusBrand";
import {ArrowLeft,HelpCircle} from "lucide-react";
import {SupportCenter} from "../../components/SupportCenter";
import {priceText} from "../../lib/billing/offers";
import "../plans/plans.css";
const groups=[
 {title:"Hesap ve sohbet",items:[
  ["NEXUS Auto nedir?","Auto, uygun ücretsiz modeller arasından seçim yapar. Ücretli modele kendiliğinden geçmez. Free hesaplarda Auto ve ücretsiz modeller için toplam 5 deneme var. Devam etmek için abone ol."],
  ["Yanıt alamıyorum. Ne yapabilirim?","Yeni bir sohbet açmayı veya başka bir kullanılabilir ücretsiz modeli seçmeyi dene. Kota veya sağlayıcı limiti bildiriliyorsa sistemde gösterilen açıklamaya göre hareket et."],
  ["Hafıza ayarlarını nasıl yönetirim?","Sohbet ekranındaki hesap menüsünden ayarları aç. Hafıza ve geçmişi hatırlama tercihlerini kontrol et."]
 ]},
 {title:"Üyelik ve kredi",items:[
  ["Pro ve Pro Plus arasındaki fark nedir?",`Pro aylık ${priceText("pro")}, Pro Plus aylık ${priceText("plus")}. Pro Plus, Pro’nun 2,5 katı aylık model kullanım hakkı sunar. Son 5 saat ve 7 gün için kalan haklarını Kullanım limitleri bölümünden takip edebilirsin.`],
  ["Kullanım hakkı nasıl azalır?","Sohbet bağlamı dahil giriş ve yanıt tokenları 5 saat ve 7 gün sonra ilgili toplamdan çıkar. Kısa mesajlar için sabit kesinti yoktur. Günlük istek ve ücretli model limitleri ayrıca uygulanır."],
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
  {groups.map(group=><section key={group.title} className="plans-faq"><h2>{t(group.title)}</h2>{group.items.map(([q,a])=><details key={q}><summary>{t(q)}</summary><p>{language==="en"&&q==="Pro ve Pro Plus arasındaki fark nedir?"?`Pro costs ${priceText("pro")}/month. Pro Plus costs ${priceText("plus")}/month and includes 2.5 times the monthly model allowance. See Usage limits for your remaining 5-hour and weekly limits.`:t(a)}</p></details>)}</section>)}
  <SupportCenter/>
  <footer className="plans-footer"><DocumentLink href="/">{t("NEXUS sohbet")}</DocumentLink> · <a href="/plans">{t("Planlar ve kullanım hakları")}</a></footer>
 </div></main>;
}
