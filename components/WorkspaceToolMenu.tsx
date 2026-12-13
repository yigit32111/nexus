"use client";
import {useInterfaceLanguage} from "./InterfaceLanguage";

import Link from "next/link";
import {useRef,useId,type ReactNode} from "react";
import {ArrowRight,ImageIcon,X} from "lucide-react";
import {workspaceTools,workspaceToolHref} from "./WorkspaceToolCatalog";
export function WorkspaceToolMenu({children,className,onLaunch,imageEnabled=false,onGenerateImage,imageReservation}:{children:ReactNode;className?:string;onLaunch?:()=>void;imageEnabled?:boolean;onGenerateImage?:()=>void;imageReservation?:string}){
 const {t}=useInterfaceLanguage();
 const dialog=useRef<HTMLDialogElement>(null);
 const id=useId();
 return <>
  <button type="button" className={className} aria-haspopup="dialog" onClick={()=>dialog.current?.showModal()}>{children}</button>
  <dialog ref={dialog} className="nexus-tool-dialog" aria-labelledby={id} onClick={e=>{if(e.target===e.currentTarget)dialog.current?.close();}}>
   <div className="nexus-tool-dialog-body">
    <header><div><small>NEXUS WORKSPACE</small><h2 id={id}>{t("Çalışma araçları")}</h2><p>{t("Kullanmak istediğin aracı doğrudan aç.")}</p></div><button type="button" aria-label={t("Araç menüsünü kapat")} onClick={()=>dialog.current?.close()}><X size={21}/></button></header>
    <div className="nexus-tool-dialog-grid">{workspaceTools.map(({id,label,description,icon:Icon})=><Link href={workspaceToolHref(id)} key={id} onClick={()=>{dialog.current?.close();onLaunch?.();}}><span className="nexus-tool-dialog-icon"><Icon size={21}/></span><span><strong>{t(label)}</strong><small>{t(description)}</small></span><ArrowRight size={16}/></Link>)}{imageEnabled&&<Link href="/studio/images" onClick={e=>{dialog.current?.close();if(onGenerateImage){e.preventDefault();onGenerateImage();}else onLaunch?.();}}> <span className="nexus-tool-dialog-icon"><ImageIcon size={21}/></span><span><strong>{t("Görsel üret")}</strong><small>{onGenerateImage?`Sohbette görsel oluştur (özel geçmişe kaydedilebilir) · ${imageReservation=== ""?"OpenRouter kredisi":(imageReservation??"$0.25")+" rezerv"}`:t("Görsel stüdyosu")}</small></span><ArrowRight size={16}/></Link>}</div>
   </div>
  </dialog>
 </>;
}
