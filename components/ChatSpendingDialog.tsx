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
  <p id="chat-spending-desc">Standart istek sınırı Pro aylık hakkının %20’sine, Pro Plus hakkının %8’ine eşittir. Daha düşük kullanım limitleri önceliklidir. Bu sınırı korumak ister misin? Bu seçimi Ayarlar → Genel bölümünden değiştirebilirsin.</p>
  <p className="chat-spending-note">Mevcut hesap bütçesi seçeneği daha pahalı yanıtlar oluşturabilir. Günlük limitler ve bakiye kontrolleri her zaman geçerlidir. Ücretsiz modeller değişmez. Seçim yapmak mesajı göndermez.</p>
  <div className="chat-spending-actions">
    <button ref={safe} type="button" onClick={()=>onChoose("capped")}>İstek sınırını koru</button>
    <button type="button" onClick={()=>onChoose("account_budget")}>Mevcut hesap bütçesini kullan</button>
  </div>
 </dialog>;
}
