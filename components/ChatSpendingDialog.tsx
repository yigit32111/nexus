"use client";
import {useEffect,useRef} from "react";
import {ShieldCheck} from "lucide-react";
import type {ChatSpendingPreference} from "../lib/core/chat-spending";

export function ChatSpendingDialog({onChoose}:{onChoose:(choice:ChatSpendingPreference)=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 const safe=useRef<HTMLButtonElement>(null);
 useEffect(()=>{
  const dialog=ref.current,previous=document.activeElement;
  if(dialog&&!dialog.open){dialog.showModal();safe.current?.focus();}
  return ()=>{if(dialog?.open)dialog.close();if(previous instanceof HTMLElement&&previous.isConnected)previous.focus();};
 },[]);
 return <dialog ref={ref} className="chat-spending-dialog" aria-labelledby="chat-spending-title" aria-describedby="chat-spending-desc" onCancel={e=>e.preventDefault()}>
  <div className="chat-spending-heading"><ShieldCheck size={24} aria-hidden="true"/><h2 id="chat-spending-title">Sohbet harcama sınırı</h2></div>
  <p id="chat-spending-desc">Ücretli sohbetlerde istek başına 0,40 dolarlık harcama tavanını korumak ister misin? Bu seçimi Ayarlar → Genel bölümünden değiştirebilirsin.</p>
  <p className="chat-spending-note">Mevcut hesap bütçesi seçeneği daha pahalı yanıtlar oluşturabilir. Günlük limitler ve bakiye kontrolleri her zaman geçerlidir. Ücretsiz modeller değişmez. Seçim yapmak mesajı göndermez.</p>
  <div className="chat-spending-actions">
    <button ref={safe} type="button" onClick={()=>onChoose("capped")}>0,40 dolar sınırını koru</button>
    <button type="button" onClick={()=>onChoose("account_budget")}>Mevcut hesap bütçesini kullan</button>
  </div>
 </dialog>;
}
