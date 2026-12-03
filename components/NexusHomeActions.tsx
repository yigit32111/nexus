"use client";
import Link from "next/link";
import {ArrowRight,BarChart3,BookOpen,ChevronRight,Code2,FileText,HelpCircle,Layers,MessageSquare,Settings,ShieldCheck,Sparkles,Wallet,Zap} from "lucide-react";
import {NexusLogo} from "./NexusBrand";
import {WorkspaceToolMenu} from "./WorkspaceToolMenu";
export function NexusHomeActions({onPrompt,onFile,imageEnabled=false,onGenerateImage,imageReservation}:{onPrompt:(text:string)=>void;onFile:()=>void;imageEnabled?:boolean;onGenerateImage?:()=>void;imageReservation?:string}){
 return <div className="nexus-home-actions">
  <div className="nexus-action-chips" aria-label="Hızlı işlemler">
   <button type="button" onClick={()=>onPrompt("Bu konuyu ayrıntılı olarak analiz et: ")}><Sparkles size={16}/> Analiz et</button>
   <button type="button" onClick={()=>onPrompt("Şu metni özetle: ")}><FileText size={16}/> Özetle</button>
   <button type="button" onClick={onFile}><BookOpen size={16}/> Dosya incele</button>
   <button type="button" onClick={()=>onPrompt("Şu görev için açıklamalı kod yaz: ")}><Code2 size={16}/> Kod yaz</button>
   <WorkspaceToolMenu imageEnabled={imageEnabled} onGenerateImage={onGenerateImage} imageReservation={imageReservation}><Layers size={16}/> Daha fazla</WorkspaceToolMenu>
  </div>
  <section className="nexus-start"><h2>NEXUS ile hemen başlayın</h2><div className="nexus-start-grid">
   <button type="button" className="nexus-start-card" onClick={()=>onPrompt("Bir fikri geliştirmek istiyorum. Bana yaratıcı başlangıç önerileri sun.")}><Zap size={23}/><span><b>Fikir geliştir</b><small>Yaratıcı seçenekleri keşfet</small></span><ArrowRight size={16}/></button>
   <Link className="nexus-start-card" href="/workspace"><Layers size={23}/><span><b>Oluştur</b><small>Belgeler, kod ve çalışma araçları</small></span><ArrowRight size={16}/></Link>
   <button type="button" className="nexus-start-card" onClick={()=>onPrompt("Bugün çalışmam gereken konular için adım adım plan hazırla.")}><BookOpen size={23}/><span><b>Çalışma planı</b><small>Öğren, planla ve takip et</small></span><ArrowRight size={16}/></button>
  </div></section>
 </div>
}
export function NexusHomeRail({isAdmin,onSettings}:{isAdmin:boolean;onSettings:()=>void}){
 return <aside className="nexus-rail" aria-label="Hızlı erişim">
  <section className="nexus-rail-card nexus-rail-management">
   <div className="nexus-rail-head"><span className="nexus-rail-icon"><ShieldCheck size={24}/></span><div><h2>{isAdmin?"Yönetici":"Çalışma alanım"}</h2><p>{isAdmin?"NEXUS yönetim araçları":"Hesabını ve araçlarını yönet"}</p></div></div>
   <nav aria-label="Yönetim ve hesap">
    {isAdmin&&<Link href="/admin"><span className="nexus-rail-item-icon"><ShieldCheck size={18}/></span><span>Admin Center</span><ChevronRight size={16}/></Link>}
    <Link href="/plans"><span className="nexus-rail-item-icon"><Wallet size={18}/></span><span>Planlar ve üyelik</span><ChevronRight size={16}/></Link>
    <button type="button" onClick={onSettings}><span className="nexus-rail-item-icon"><Settings size={18}/></span><span>Hesap ayarları</span><ChevronRight size={16}/></button>
    <Link href="/workspace"><span className="nexus-rail-item-icon"><Layers size={18}/></span><span>Çalışma araçları</span><ChevronRight size={16}/></Link>
    <Link href="/dashboard"><span className="nexus-rail-item-icon"><BarChart3 size={18}/></span><span>Kullanım ve raporlar</span><ChevronRight size={16}/></Link>
   </nav>
  </section>
  <section className="nexus-rail-card nexus-rail-support">
   <div className="nexus-rail-head"><span className="nexus-rail-icon"><HelpCircle size={24}/></span><div><h2>Yardım ve destek</h2><p>NEXUS her adımda yanında</p></div></div>
   <div className="nexus-rail-copy"><NexusLogo size={52} decorative/><div><strong>NEXUS Yardım Merkezi</strong><p>Rehberler ve insan destekli yardım.</p></div></div>
   <Link href="/help" className="nexus-rail-link"><MessageSquare size={17}/> <span>Yardım merkezine git</span><ArrowRight size={16}/></Link>
   <nav className="nexus-rail-support-links" aria-label="Destek kısayolları">
    <Link href="/help#support-tickets"><span className="nexus-rail-item-icon"><MessageSquare size={17}/></span><span>Destek talepleri</span><ChevronRight size={15}/></Link>
    <Link href="/help#faq"><span className="nexus-rail-item-icon"><BookOpen size={17}/></span><span>Sık sorulan sorular</span><ChevronRight size={15}/></Link>
   </nav>
  </section>
 </aside>
}
