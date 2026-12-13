"use client";
import {useInterfaceLanguage} from "./InterfaceLanguage";

import Link from "next/link";
import {ArrowRight,BookOpen,Code2,FileText,Layers,Sparkles,Zap} from "lucide-react";
import {WorkspaceToolMenu} from "./WorkspaceToolMenu";
export function NexusHomeActions({onPrompt,onFile,imageEnabled=false,onGenerateImage,imageReservation}:{onPrompt:(text:string)=>void;onFile:()=>void;imageEnabled?:boolean;onGenerateImage?:()=>void;imageReservation?:string}){
 const {t}=useInterfaceLanguage();
 return <div className="nexus-home-actions">
  <div className="nexus-action-chips" aria-label={t("Hızlı işlemler")}>
   <button type="button" onClick={()=>onPrompt("Bu konuyu ayrıntılı olarak analiz et: ")}><Sparkles size={16}/> {t("Analiz et")}</button>
   <button type="button" onClick={()=>onPrompt("Şu metni özetle: ")}><FileText size={16}/> {t("Özetle")}</button>
   <button type="button" onClick={onFile}><BookOpen size={16}/> {t("Dosya incele")}</button>
   <button type="button" onClick={()=>onPrompt("Şu görev için açıklamalı kod yaz: ")}><Code2 size={16}/> {t("Kod yaz")}</button>
   <WorkspaceToolMenu imageEnabled={imageEnabled} onGenerateImage={onGenerateImage} imageReservation={imageReservation}><Layers size={16}/> {t("Daha fazla")}</WorkspaceToolMenu>
  </div>
  <section className="nexus-start"><h2>{t("NEXUS ile hemen başlayın")}</h2><div className="nexus-start-grid">
   <button type="button" className="nexus-start-card" onClick={()=>onPrompt("Bir fikri geliştirmek istiyorum. Bana yaratıcı başlangıç önerileri sun.")}><Zap size={23}/><span><b>{t("Fikir geliştir")}</b><small>{t("Yaratıcı seçenekleri keşfet")}</small></span><ArrowRight size={16}/></button>
   <Link className="nexus-start-card" href="/workspace" prefetch={false}><Layers size={23}/><span><b>{t("Oluştur")}</b><small>{t("Belgeler, kod ve çalışma araçları")}</small></span><ArrowRight size={16}/></Link>
   <button type="button" className="nexus-start-card" onClick={()=>onPrompt("Bugün çalışmam gereken konular için adım adım plan hazırla.")}><BookOpen size={23}/><span><b>{t("Çalışma planı")}</b><small>{t("Öğren, planla ve takip et")}</small></span><ArrowRight size={16}/></button>
  </div></section>
 </div>
}
