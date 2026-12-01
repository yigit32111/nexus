import type {Metadata} from "next";
import Link from "next/link";
import {ArrowRight, ArrowUpRight, Brain, FileText, Globe, Layers, MessageSquare, Mic, Plus, Search, ShieldCheck, Sparkles, Code2, Check} from "lucide-react";
import {NexusLogo} from "../../components/NexusBrand";
import s from "./landing.module.css";

export const metadata:Metadata={title:"NEXUS AI — Düşün, öğren, üret.",description:"Yapay zekâ sohbeti, kaynaklı araştırma ve kişisel çalışma alanı.",alternates:{canonical:"https://nexus-ifn5.onrender.com/welcome"},openGraph:{title:"NEXUS AI — Düşün, öğren, üret.",description:"Türkçe yapay zekâ sohbeti, kaynaklı araştırma ve kişisel çalışma alanı.",url:"https://nexus-ifn5.onrender.com/welcome",siteName:"NEXUS AI",locale:"tr_TR",type:"website"}};

const features=[
 {icon:Sparkles,title:"Akıllı model seçimi",text:"NEXUS Auto, soruna uygun doğrulanmış ücretsiz modeller arasından seçim yapar."},
 {icon:Globe,title:"Kaynaklı araştırma",text:"Web araştırmasını aç, ilgili kaynakları incele ve bilgiyi karşılaştır."},
 {icon:Brain,title:"Kişisel hafıza",text:"İzin verdiğin notlar ve proje bağlamıyla çalışmalarına devam et."},
 {icon:Layers,title:"Multi-AI ve Agent",text:"Model cevaplarını karşılaştır, onayladığın adımlarla işlerini planla."},
 {icon:FileText,title:"Belgeler ve Canvas",text:"PDF, Word, Excel ve sunum gibi çıktıları hazırlamak için çalışma araçlarını kullan."},
 {icon:Mic,title:"Sesli sohbet",text:"Desteklenen tarayıcılarda sesle yaz ve yanıtları dinle."},
 {icon:Code2,title:"Code Lab",text:"Sınırlı, tarayıcı içi kod deneyleri ve hesaplamalar yap."},
 {icon:ShieldCheck,title:"Hesap ve veri kontrolü",text:"Hafıza tercihlerini, sohbet geçmişini ve hesap ayarlarını yönet."}
];

export default function Welcome(){
 return <main className={s.landing}>
  <header className={s.nav}>
   <Link className={s.brand} href="/welcome"><NexusLogo size={32} decorative/><span>NEXUS <b>AI</b></span></Link>
   <nav aria-label="Ana menü" className={s.links}><a href="#ozellikler">Özellikler</a><a href="#demo">Çalışma alanı</a><Link href="/plans">Planlar</Link><Link href="/dashboard">Kontrol paneli</Link></nav>
   <Link href="/login" className={s.navCta}>Giriş yap <ArrowUpRight size={15}/></Link>
  </header>
  <section className={s.hero}>
   <span className={s.eyebrow}><span/> NEXUS AI 6.5</span>
   <h1>Fikirlerinden fazlasını<br className={s.desktopBreak}/> <span>ortaya çıkar.</span></h1>
   <p>Yapay zekâ sohbeti, kaynaklı araştırma ve kişisel çalışma alanı. Düşün, öğren ve üret — tek bir yerde.</p>
   <div className={s.actions}><Link href="/login" className={s.primary}>NEXUS&apos;u kullanmaya başla <ArrowRight size={20}/></Link><a href="#demo" className={s.secondary}>Çalışma alanını keşfet</a></div>
   <p className={s.micro}>Ücretsiz model seçenekleri · Kullanım kotaları geçerlidir</p>
  </section>
  <section id="demo" className={s.demoSection} aria-labelledby="demo-title">
   <div className={s.sectionHead}><div><span className={s.kicker}>TEK ÇALIŞMA ALANI</span><h2 id="demo-title">Fikirden sonuca.</h2></div><p>Örnek arayüz önizlemesi. Gerçek kullanıcı verisi içermez.</p></div>
   <div className={s.demo}>
    <div className={s.demoTop}><div className={s.dots}><i/><i/><i/></div><span>NEXUS Workspace</span><span className={s.demoBadge}>ÖRNEK</span></div>
    <div className={s.demoBody}>
     <aside className={s.demoSide} aria-label="Örnek menü">
      <div className={s.demoBrand}><NexusLogo size={28} decorative/> NEXUS</div>
      <div className={s.demoNew}><Plus size={15}/> Yeni sohbet</div>
      <div className={s.demoMenu}><MessageSquare size={15}/> Sohbet</div><div className={s.demoMenu}><Search size={15}/> Araştırma</div><div className={s.demoMenu}><Layers size={15}/> Multi-AI</div><div className={s.demoMenu}><FileText size={15}/> Belgeler</div>
      <span className={s.demoLabel}>PROJELER</span><div className={s.demoMenu}>Fikirlerim</div><div className={s.demoMenu}>Öğrenme notları</div>
     </aside>
     <div className={s.demoMain}><div className={s.demoToolbar}><span><Sparkles size={15}/> NEXUS Auto</span><span>Örnek sohbet</span></div><div className={s.demoContent}>
       <div className={s.demoPrompt}>Yeni bir proje için nereden başlamalıyım?</div>
       <div className={s.demoAnswer}><NexusLogo size={30} decorative/><div><strong>İlk adımı birlikte planlayalım.</strong><p>Hedefini tanımla, ihtiyaçlarını belirle ve uygulanabilir bir yol haritası oluştur.</p><div className={s.demoChecks}><span><Check size={15}/> Hedef ve kapsam</span><span><Check size={15}/> Araştırma ve kaynaklar</span><span><Check size={15}/> Adım adım uygulama</span></div></div></div>
       <div className={s.demoComposer}><span>NEXUS&apos;a bir şey sor...</span><ArrowUpRight size={18}/></div>
     </div></div>
    </div>
   </div>
   <p className={s.demoCaption}>Statik ürün gösterimi · Denemek için hesabına giriş yap.</p>
  </section>
  <section id="ozellikler" className={s.featureSection}>
   <span className={s.kicker}>NEXUS EKOSİSTEMİ</span><h2>İhtiyacın olan araçlar.<br/>Tek bir deneyim.</h2>
   <div className={s.featureGrid}>{features.map(({icon:Icon,title,text})=><article className={s.feature} key={title}><span className={s.featureIcon}><Icon size={25}/></span><h3>{title}</h3><p>{text}</p></article>)}</div>
  </section>
  <section className={s.closing}><span className={s.kicker}>BUGÜN BAŞLA</span><h2>Bir sonraki fikrin ne?</h2><p>NEXUS çalışma alanını keşfet.</p><Link href="/login" className={s.primary}>NEXUS&apos;a giriş yap <ArrowRight size={20}/></Link></section>
  <footer className={s.footer}><Link href="/welcome" className={s.brand}><NexusLogo size={26} decorative/> NEXUS AI</Link><span>© 2026 NEXUS AI</span><Link href="/plans">Üyelik planları</Link><Link href="/help">Yardım merkezi</Link></footer>
 </main>
}
