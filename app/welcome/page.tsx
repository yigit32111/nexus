import type {Metadata} from "next";
import Link from "next/link";
import {ArrowRight,ArrowUpRight,Brain,FileText,Globe,Layers,Mic,ShieldCheck,Sparkles,Code2,Check,Zap,BookOpen,HelpCircle,BarChart3} from "lucide-react";
import {NexusLogo,NexusWordmark} from "../../components/NexusBrand";
import {FloorplanPreview} from "../../components/FloorplanPreview";
import s from "./landing.module.css";
// Next.js must render this page per request to attach the proxy-generated nonce.
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"NEXUS AI — Tek Platform. Sonsuz Olasılık.",description:"Türkçe yapay zekâ sohbeti, kaynaklı araştırma ve kişisel çalışma alanı.",alternates:{canonical:"https://nexus-ifn5.onrender.com/welcome"},openGraph:{title:"NEXUS AI — Tek Platform. Sonsuz Olasılık.",description:"Türkçe yapay zekâ sohbeti, kaynaklı araştırma ve kişisel çalışma alanı.",url:"https://nexus-ifn5.onrender.com/welcome",siteName:"NEXUS AI",locale:"tr_TR",type:"website"}};
const features=[
 {icon:Zap,title:"Yapay zekâ sohbeti",text:"NEXUS Auto ve seçili modellerle düşün, öğren.",href:"/login"},
 {icon:FileText,title:"İçerik ve belgeler",text:"PDF, Word, Excel ve sunum araçlarını keşfet.",href:"/workspace"},
 {icon:Code2,title:"Kod yardımcısı",text:"Kod yaz, Canvas ve Code Lab ile çalış.",href:"/workspace"},
 {icon:Globe,title:"Kaynaklı araştırma",text:"Web kaynaklarını incele ve karşılaştır.",href:"/workspace"},
 {icon:Brain,title:"Kişisel hafıza",text:"Onayladığın notlarla bağlamını yönet.",href:"/login"},
 {icon:Layers,title:"Multi-AI ve Agent",text:"Yanıtları karşılaştır, onaylı adımlarla planla.",href:"/workspace"},
 {icon:Mic,title:"Sesli sohbet",text:"Desteklenen tarayıcılarda sesle yaz ve dinle.",href:"/login"},
 {icon:BarChart3,title:"Kullanım ve maliyet",text:"Kullanımını ve varsa model kredilerini takip et.",href:"/dashboard"},
];
export default function Welcome(){
 return <main className={s.landing}>
  <header className={s.nav}><Link className={s.brand} href="/welcome" prefetch={false} aria-label="NEXUS ana sayfa"><NexusWordmark size={40}/></Link>
   <nav className={s.links} aria-label="Ana menü"><Link href="/welcome" prefetch={false} className={s.active}>Ana sayfa</Link><a href="#ozellikler">Özellikler</a><Link href="/plans">Planlar</Link><Link href="/help">Yardım</Link></nav>
   <Link href="/login" className={s.navCta}>Giriş yap <ArrowUpRight size={16}/></Link>
  </header>
  <section className={s.hero+" nexus-gold-atmosphere"}><div className={s.heroBody}><NexusWordmark hero size={150}/>
   <h1>Tek yapay zekâ platformu</h1><p>Fikirlerinden fazlasını ortaya çıkar.</p>
   <div className={s.actions}><Link className={s.primary} href="/login"><Zap size={21}/> NEXUS&apos;u kullanmaya başla <ArrowRight size={20}/></Link><Link className={s.secondary} href="/plans"><Layers size={21}/> Planları gör <ArrowRight size={19}/></Link></div>
   <div className={s.trust}><span><Zap size={16}/> Ücretsiz başlangıç</span><span><Check size={17}/> Esnek planlar</span><span><ShieldCheck size={17}/> Hesap ve veri kontrolü</span></div>
   <p className={s.micro}>Kullanım kotaları ve model erişim koşulları geçerlidir.</p>
  </div></section>
  <div className={s.contentGrid} id="ozellikler"><section className={s.features}><div className={s.sectionHead}><h2>NEXUS ile neler yapabilirsin?</h2><Link href="/login">Çalışmaya başla <ArrowRight size={16}/></Link></div>
   <div className={s.featureGrid}>{features.map(({icon:Icon,title,text,href})=><Link className={s.feature} href={href} key={title}><span className={s.featureIcon}><Icon size={24}/></span><span><b>{title}</b><small>{text}</small></span><ArrowRight className={s.featureArrow} size={19}/></Link>)}</div>
  </section><aside className={s.help}><NexusLogo size={72} decorative/><h2>NEXUS Yardım Merkezi</h2><p>Rehberler ve insan destekli yardım talepleriyle NEXUS'tan en iyi şekilde yararlan.</p><nav aria-label="Destek"><Link href="/help#faq"><BookOpen size={19}/> Sık sorulan sorular <ArrowRight size={16}/></Link><Link href="/help#support-tickets"><HelpCircle size={19}/> Destek talepleri <ArrowRight size={16}/></Link></nav><Link href="/help" className={s.helpCta}>Yardım merkezine git <ArrowUpRight size={17}/></Link></aside></div>
  <FloorplanPreview/>
  <section className={s.bottom}><span><Sparkles size={24}/> Çoklu model seçenekleri</span><span><FileText size={24}/> Belge çalışma araçları</span><span><Globe size={24}/> Türkçe deneyim</span><span><ShieldCheck size={24}/> Hesap tercihleri</span></section>
  <footer className={s.footer}><Link href="/welcome" prefetch={false} className={s.brand}><NexusWordmark size={28}/></Link><span>© 2026 NEXUS AI</span><Link href="/plans">Üyelik planları</Link><Link href="/help">Yardım merkezi</Link></footer>
 </main>
}
