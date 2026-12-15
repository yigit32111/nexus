"use client";
import {useInterfaceLanguage,LanguageSwitch} from "../../components/InterfaceLanguage";

import Link from "next/link";
import {ArrowRight,ArrowUpRight,Brain,FileText,Globe,Layers,Mic,ShieldCheck,Sparkles,Code2,Check,Zap,BookOpen,HelpCircle,BarChart3} from "lucide-react";
import {NexusLogo,NexusWordmark} from "../../components/NexusBrand";
import {useState} from "react";
import s from "./landing.module.css";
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
const showcase=[
 {icon:Sparkles, label:["Sohbet","Chat"],title:["Fikrini bir adım ileri taşı.","Take your idea further."],description:["NEXUS Auto veya seçtiğin modelle fikir üret, öğren ve yaz.","Explore, learn and write with NEXUS Auto or your chosen model."],prompt:["Yeni bir proje için fikir üret.","Brainstorm ideas for a new project."],lines:["01","02","03"]},
 {icon:Globe,label:["Araştırma","Research"],title:["Kaynaklarla daha derine in.","Go deeper with sources."],description:["Web kaynaklarını incele, karşılaştır ve araştırmanı düzenle.","Explore, compare and organize web sources."],prompt:["Bu konuyu kaynaklarla araştır.","Research this topic with sources."],lines:["01","02","03"]},
 {icon:Code2,label:["Kod","Code"],title:["Fikirden koda geç.","Turn ideas into code."],description:["Canvas ve Code Lab ile kod üzerinde çalış.","Work on code with Canvas and Code Lab."],prompt:["Bir web arayüzü tasarla.","Design a web interface."],lines:["01","02","03"]},
 {icon:FileText,label:["Belgeler","Documents"],title:["Çalışmanı bir belgeye dönüştür.","Turn your work into a document."],description:["Belge, tablo ve sunum araçlarını keşfet.","Explore document, spreadsheet and presentation tools."],prompt:["Proje için bir sunum hazırla.","Prepare a presentation for the project."],lines:["01","02","03"]}
] as const;
export function WelcomeContent(){
 const {t,language}=useInterfaceLanguage();
 const [selected,setSelected]=useState(0);
 const lang=language==="en"?1:0;
 const current=showcase[selected];
 const PreviewIcon=current.icon;
 return <main className={s.landing} data-nexus-page="public-welcome">
  <header className={s.nav}><a className={s.brand} href="/welcome" aria-label={t("NEXUS ana sayfa")}><NexusWordmark size={40}/></a>
   <nav className={s.links} aria-label={t("Ana menü")}><a href="/welcome" className={s.active}>{t("Ana sayfa")}</a><a href="#ozellikler">{t("Özellikler")}</a><Link href="/plans">{t("Planlar")}</Link><Link href="/help">{t("Yardım")}</Link></nav>
   <LanguageSwitch/><Link href="/login" className={s.navCta}>{t("Giriş yap")} <ArrowUpRight size={16}/></Link>
  </header>
  <section className={s.hero+" nexus-gold-atmosphere"}><div className={s.heroBody}><div className={s.heroMark}><NexusWordmark hero size={150}/></div>
   <h1>{lang?"From learning to innovation.":"Öğrenmeden inovasyona."}</h1><p>{lang?"An AI workspace for students and young builders. Learn, research, code and turn ideas into real projects.":"Öğrenciler ve genç geliştiriciler için yapay zekâ çalışma alanı. Öğren, araştır, kodla ve fikirlerini gerçek projelere dönüştür."}</p>
   <div className={s.actions}><Link className={s.primary} href="/login"><Zap size={21}/> {t("NEXUS'u kullanmaya başla")} <ArrowRight size={20}/></Link><Link className={s.secondary} href="/plans"><Layers size={21}/> {t("Planları gör")} <ArrowRight size={19}/></Link></div>
   <div className={s.trust}><span><Zap size={16}/> {t("Ücretsiz başlangıç")}</span><span><Check size={17}/> {t("Esnek planlar")}</span><span><ShieldCheck size={17}/> {t("Hesap ve veri kontrolü")}</span></div>
   <p className={s.micro}>{t("Kullanım kotaları ve model erişim koşulları geçerlidir.")}</p>
  </div></section>
  <section className={s.showcase} aria-labelledby="showcase-title">
   <div className={s.showcaseIntro}>
    <div className={s.eyebrow}><span/> NEXUS AI · WORKSPACE</div>
    <h2 id="showcase-title">{current.title[lang]}</h2>
    <p>{current.description[lang]}</p>
    <div className={s.showcaseControls} role="group" aria-label={lang?"Product features":"Ürün özellikleri"}>{showcase.map(({icon:Icon,label},i)=><button key={label[0]} type="button" aria-pressed={selected===i} onClick={()=>setSelected(i)}><Icon size={18}/>{label[lang]}</button>)}</div>
    <Link className={s.showcaseLink} href="/login">{t("Çalışmaya başla")} <ArrowRight size={18}/></Link>
   </div>
   <div className={s.preview} aria-label={lang?"Illustrative product preview":"Temsili ürün önizlemesi"}>
    <div className={s.previewTop}><NexusLogo size={27} decorative/><strong>NEXUS</strong><span>{lang?"Concept preview":"Temsili önizleme"}</span></div>
    <div key={selected} className={s.previewContent}>
     <div className={s.previewPrompt}><span>{current.prompt[lang]}</span><ArrowUpRight size={18}/></div>
     <div className={s.previewResponse}><div className={s.previewIcon}><PreviewIcon size={25}/></div><div><strong>{current.label[lang]}</strong><div className={s.previewLines} aria-hidden="true">{current.lines.map(line=><i key={line}/>)}</div></div></div>
     <div className={s.previewTags}><span><Check size={14}/> {lang?"Workspace":"Çalışma alanı"}</span><span><Sparkles size={14}/> NEXUS</span></div>
    </div>
    <div className={s.previewBottom} aria-hidden="true"><span/><span/><span/></div>
   </div>
  </section>
  <div className={s.contentGrid} id="ozellikler"><section className={s.features}><div className={s.sectionHead}><h2>{t("NEXUS ile neler yapabilirsin?")}</h2><Link href="/login">{t("Çalışmaya başla")} <ArrowRight size={16}/></Link></div>
   <div className={s.featureGrid}>{features.map(({icon:Icon,title,text,href})=><Link className={s.feature} href={href} key={title}><span className={s.featureIcon}><Icon size={24}/></span><span><b>{t(title)}</b><small>{t(text)}</small></span><ArrowRight className={s.featureArrow} size={19}/></Link>)}</div>
  </section><aside className={s.help}><NexusLogo size={72} decorative/><h2>{t("NEXUS Yardım Merkezi")}</h2><p>{t("Rehberler ve insan destekli yardım talepleriyle NEXUS'tan en iyi şekilde yararlan.")}</p><nav aria-label={t("Destek")}><Link href="/help#faq"><BookOpen size={19}/> {t("Sık sorulan sorular")} <ArrowRight size={16}/></Link><Link href="/help#support-tickets"><HelpCircle size={19}/> {t("Destek talepleri")} <ArrowRight size={16}/></Link></nav><Link href="/help" className={s.helpCta}>{t("Yardım merkezine git")} <ArrowUpRight size={17}/></Link></aside></div>

  <section className={s.bottom}><span><Sparkles size={24}/> {t("Çoklu model seçenekleri")}</span><span><FileText size={24}/> {t("Belge çalışma araçları")}</span><span><Globe size={24}/> {t("Türkçe deneyim")}</span><span><ShieldCheck size={24}/> {t("Hesap tercihleri")}</span></section>
  <footer className={s.footer}><a href="/welcome" className={s.brand}><NexusWordmark size={28}/></a><span>© 2026 NEXUS AI</span><Link href="/plans">{t("Üyelik planları")}</Link><Link href="/help">{t("Yardım merkezi")}</Link></footer>
 </main>
}
