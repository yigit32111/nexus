"use client";
import Link from "next/link";
import {useEffect,useRef} from "react";
import {History,Layers,Plus,UserRound} from "lucide-react";

type Props={historyOpen:boolean;busy:boolean;onHistory:()=>void;onNew:()=>void;onAccount:()=>void};
export function NexusMobileNav({historyOpen,busy,onHistory,onNew,onAccount}:Props){
 const ref=useRef<HTMLElement>(null);
 useEffect(()=>{
  const root=ref.current?.closest<HTMLElement>(".nexus-app");
  const viewport=window.visualViewport;
  if(!root||!viewport)return;
  const media=window.matchMedia("(max-width: 820px)");
  function update(){
   if(!root||!viewport)return;
   const field=document.activeElement;
   const editing=field instanceof HTMLElement&&field.matches("textarea,input:not([type=checkbox]):not([type=radio]):not([type=file]),[contenteditable=true]");
   // Do not resize for pinch zoom. Only follow a keyboard-sized visual viewport change.
   const keyboard=media.matches&&editing&&Math.abs(viewport.scale-1)<0.02&&window.innerHeight-viewport.height>100;
   root.classList.toggle("mobile-keyboard",keyboard);
   if(keyboard)root.style.setProperty("--nexus-mobile-height",Math.floor(viewport.height)+"px");
   else root.style.removeProperty("--nexus-mobile-height");
  }
  update();
  viewport.addEventListener("resize",update);
  window.addEventListener("resize",update);
  document.addEventListener("focusin",update);
  document.addEventListener("focusout",update);
  return ()=>{
   viewport.removeEventListener("resize",update);window.removeEventListener("resize",update);
   document.removeEventListener("focusin",update);document.removeEventListener("focusout",update);
   root.classList.remove("mobile-keyboard");root.style.removeProperty("--nexus-mobile-height");
  };
 },[]);
 return <nav ref={ref} className="nexus-mobile-nav" aria-label="Mobil navigasyon">
  <button type="button" aria-expanded={historyOpen} onClick={onHistory}><History size={22}/><span>Sohbetler</span></button>
  <button type="button" className="mobile-new" disabled={busy} onClick={onNew}><span className="mobile-new-icon"><Plus size={22}/></span><span>Yeni sohbet</span></button>
  <Link href="/workspace"><Layers size={22}/><span>Araçlar</span></Link>
  <button type="button" onClick={onAccount}><UserRound size={22}/><span>Hesabım</span></button>
 </nav>;
}
