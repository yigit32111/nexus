"use client";
import {useInterfaceLanguage} from "./InterfaceLanguage";

import Link from "next/link";
import {useEffect,useRef} from "react";
import {History,Layers,Plus,UserRound} from "lucide-react";

type Props={historyOpen:boolean;busy:boolean;onHistory:()=>void;onNew:()=>void;onAccount:()=>void};
export function NexusMobileNav({historyOpen,busy,onHistory,onNew,onAccount}:Props){
 const {t,language}=useInterfaceLanguage();
 const ref=useRef<HTMLElement>(null);
 useEffect(()=>{
  const root=ref.current?.closest<HTMLElement>(".nexus-app");
  const viewport=window.visualViewport;
  if(!root||!viewport)return;
  const media=window.matchMedia("(max-width: 820px)");
  let frame=0;
  let height=0;
  function update(){
   if(!frame)frame=window.requestAnimationFrame(applyViewport);
  }
  function applyViewport(){
   frame=0;
   if(!root||!viewport)return;
   const field=document.activeElement;
   const editing=field instanceof HTMLElement&&field.matches("textarea,input:not([type=checkbox]):not([type=radio]):not([type=file]),[contenteditable=true]");
   // Do not resize for pinch zoom. Only follow a keyboard-sized visual viewport change.
   const keyboard=media.matches&&editing&&Math.abs(viewport.scale-1)<0.02&&window.innerHeight-viewport.height>100;
   const next=keyboard?Math.max(0,Math.floor(viewport.height)):0;
   if(next===height)return;
   height=next;
   root.classList.toggle("mobile-keyboard",height>0);
   if(height)root.style.setProperty("--nexus-mobile-height",height+"px");
   else root.style.removeProperty("--nexus-mobile-height");
  }
  applyViewport();
  viewport.addEventListener("scroll",update);
  window.addEventListener("pageshow",update);
  viewport.addEventListener("resize",update);
  window.addEventListener("resize",update);
  document.addEventListener("focusin",update);
  document.addEventListener("focusout",update);
  return ()=>{
   if(frame)window.cancelAnimationFrame(frame);
   viewport.removeEventListener("scroll",update);
   window.removeEventListener("pageshow",update);
   viewport.removeEventListener("resize",update);window.removeEventListener("resize",update);
   document.removeEventListener("focusin",update);document.removeEventListener("focusout",update);
   root.classList.remove("mobile-keyboard");root.style.removeProperty("--nexus-mobile-height");
  };
 },[]);
 return <nav ref={ref} className="nexus-mobile-nav" aria-label={t("Mobil navigasyon")}>
  <button type="button" aria-expanded={historyOpen} onClick={onHistory}><History size={22}/><span>{t("Sohbetler")}</span></button>
  <button type="button" className="mobile-new" disabled={busy} onClick={onNew}><span className="mobile-new-icon"><Plus size={22}/></span><span>{t("Yeni sohbet")}</span></button>
  <Link href="/workspace" prefetch={false}><Layers size={22}/><span>{language==="en"?"Work":"Çalışma"}</span></Link>
  <button type="button" onClick={onAccount}><UserRound size={22}/><span>{t("Hesabım")}</span></button>
 </nav>;
}
