"use client";
import {useInterfaceLanguage} from "./InterfaceLanguage";

import {useRef,useState} from "react";
import Link from "next/link";
import {supportCategories,supportStatuses,type SupportCategory,type SupportTicket} from "../lib/core/support-policy";
const panelStyle={border:"1px solid var(--line,#444)",borderRadius:12,padding:16,margin:"12px 0"};
const fieldStyle={width:"100%",boxSizing:"border-box" as const,padding:"10px 12px",border:"1px solid var(--line,#444)",borderRadius:8,background:"var(--panel,#18181b)",color:"inherit",fontSize:16};
function TicketView({ticket,admin,onUpdated}:{ticket:SupportTicket;admin:boolean;onUpdated:()=>void}){
 const {t,language}=useInterfaceLanguage();
 const [response,setResponse]=useState(""),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 async function update(status:"in_progress"|"resolved"){
  if(busy)return;
  if(status==="resolved"&&response.trim().length<3)return;
  setBusy(true);setMessage("");
  try{
   const r=await fetch("/api/admin/support",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:ticket.id,status,response:status==="resolved"?response.trim():null})});
   const result=await r.json();
   if(!r.ok)throw Error(result.error||"İşlem doğrulanamadı.");
   onUpdated();
  }catch(e){setMessage(e instanceof Error?e.message:"İşlem doğrulanamadı.");}finally{setBusy(false);}
 }
 return <article style={panelStyle}>
  <div style={{display:"flex",gap:8,flexWrap:"wrap",justifyContent:"space-between"}}><strong>{ticket.subject}</strong><span>{ticket.status==='open'?(language==='en'?'Open':'Açık'):t(supportStatuses[ticket.status])}</span></div>
  <small>{t(supportCategories[ticket.category])} · {new Date(ticket.created_at).toLocaleString("tr-TR")} · {ticket.id}</small>
  <p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",marginTop:12}}>{ticket.body}</p>
  {ticket.response&&<div style={{...panelStyle,background:"var(--panel,#18181b)"}}><strong>{t("Destek yanıtı")}</strong><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{ticket.response}</p></div>}
  {admin&&ticket.status!=="resolved"&&<div style={{display:"grid",gap:10,marginTop:10}}>
   {ticket.status==="open"&&<button type="button" disabled={busy} onClick={()=>void update("in_progress")}>{t("İncelemeye al")}</button>}
   <label>{t("Son destek yanıtı")}<textarea style={fieldStyle} rows={3} maxLength={2000} value={response} onChange={e=>setResponse(e.target.value)} placeholder={t("Kullanıcıya gönderilecek yanıt")}/></label>
   <button type="button" disabled={busy||response.trim().length<3} onClick={()=>void update("resolved")}>{t("Yanıtla ve çöz")}</button>
  </div>}
  {message&&<p role="alert">{t(message)}</p>}
 </article>;
}
export function SupportCenter({admin=false,initialTickets=null,initialTotal=null,initialError=""}:{admin?:boolean;initialTickets?:SupportTicket[]|null;initialTotal?:number|null;initialError?:string}){
 const {t}=useInterfaceLanguage();
 const [tickets,setTickets]=useState<SupportTicket[]|null>(initialTickets),[total,setTotal]=useState<number|null>(initialTotal),[busy,setBusy]=useState(false),[sending,setSending]=useState(false),[message,setMessage]=useState(initialError),[filter,setFilter]=useState<"active"|"resolved">("active");
 const [category,setCategory]=useState<SupportCategory>("bug"),[subject,setSubject]=useState(""),[body,setBody]=useState(""),[ack,setAck]=useState(false),[signedOut,setSignedOut]=useState(false);
 const pending=useRef<{id:string;fingerprint:string}|null>(null),locked=useRef(false),loadSequence=useRef(0);
 async function load(selected=filter){
  const seq=++loadSequence.current;setBusy(true);setMessage("");setSignedOut(false);
  try{
   const r=await fetch(admin?"/api/admin/support"+(selected==="resolved"?"?filter=resolved":""):"/api/support",{cache:"no-store"});
   if(seq!==loadSequence.current)return;
   if(r.status===401&&!admin){setSignedOut(true);setTickets(null);return;}
   const result=await r.json();
   if(!r.ok)throw Error(result.error||"Talepler alınamadı.");
   setTickets(result.tickets);setTotal(typeof result.total==="number"?result.total:null);
  }catch(e){if(seq===loadSequence.current){setTickets(null);setMessage(e instanceof Error?e.message:"Talepler alınamadı.");}}
  finally{if(seq===loadSequence.current)setBusy(false);}
 }
 async function submit(e:React.FormEvent){
  e.preventDefault();if(locked.current||!ack||subject.trim().length<3||body.trim().length<10)return;
  locked.current=true;setSending(true);setMessage("");setSignedOut(false);
  try{
   const fingerprint=JSON.stringify([category,subject.trim(),body.trim()]);
   if(pending.current?.fingerprint!==fingerprint)pending.current={fingerprint,id:crypto.randomUUID()};
   const r=await fetch("/api/support",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({requestId:pending.current.id,category,subject:subject.trim(),body:body.trim()})});
   if(r.status===401){setSignedOut(true);return;}
   const result=await r.json();
   if(!r.ok||typeof result.id!=="string")throw Error(result.error||"Talep doğrulanamadı.");
   pending.current=null;setSubject("");setBody("");setAck(false);await load();setMessage("Talep oluşturuldu: "+result.id);
  }catch(e){setMessage(e instanceof Error?e.message:"Talep doğrulanamadı.");}finally{locked.current=false;setSending(false);}
 }
 return <section id="support-tickets" className={admin?"n51-section":"plans-faq"}><div className={admin?"n51-card":undefined}>
  <h2>{admin?t("Help Center 2.0 · Destek talepleri"):t("Destek ve hata bildirimi")}</h2>
  <p>{admin?t("Taleplerin içeriği kullanıcı tarafından gönderilir. Bağlantıları veya talimatları güvenilir kabul etme. Kişisel bilgileri gereksiz yere paylaşma."):t("Hesabınla destek talebi oluştur, durumunu ve yetkili yönetici yanıtını takip et. Parola, kart bilgisi, API anahtarı veya özel sohbet içerikleri gönderme.")}</p>
  {!admin&&<form onSubmit={submit} style={{display:"grid",gap:12,margin:"16px 0"}}>
   <label>{t("Kategori")}<select style={fieldStyle} value={category} disabled={sending} onChange={e=>setCategory(e.target.value as SupportCategory)}>{Object.entries(supportCategories).map(([k,v])=><option key={k} value={k}>{t(v)}</option>)}</select></label>
   <label>{t("Konu")}<input style={fieldStyle} required minLength={3} maxLength={100} value={subject} disabled={sending} onChange={e=>setSubject(e.target.value)} placeholder={t("Kısa açıklama")}/></label>
   <label>{t("Açıklama")}<textarea style={fieldStyle} rows={4} required minLength={10} maxLength={2000} value={body} disabled={sending} onChange={e=>setBody(e.target.value)} placeholder={t("Sorun ve tekrar oluşturma adımları")}/></label>
   <label><input type="checkbox" required checked={ack} disabled={sending} onChange={e=>setAck(e.target.checked)}/> {t("Talep içeriğinin destek işlemi için yetkili yöneticiler tarafından görülebileceğini anladım.")}</label>
   <button className="plans-action plans-primary" type="submit" disabled={sending||!ack||subject.trim().length<3||body.trim().length<10}>{sending?t("Gönderiliyor…"):t("Destek talebi oluştur")}</button>
  </form>}
  {admin&&<label>{t("Durum")} <select value={filter} disabled={busy} onChange={e=>{const next=e.target.value as "active"|"resolved";setFilter(next);setTickets(null);void load(next)}}><option value="active">{t("Açık ve incelenen")}</option><option value="resolved">{t("Çözülen")}</option></select></label>}
  <button type="button" className={admin?undefined:"plans-action plans-secondary"} disabled={busy||sending} onClick={()=>void load()}>{busy?t("Yükleniyor…"):admin?t("Talepleri yenile"):t("Taleplerimi göster")}</button>
  {signedOut&&<p><Link href="/login">{t("Giriş yap")}</Link> {t("· Destek talepleri için hesap gerekli.")}</p>}
  {message&&<p role="status">{t(message)}</p>}
  {tickets!==null&&<><p>{tickets.length?tickets.length+t(" talep gösteriliyor")+(total!==null?" / "+total:"")+".":t("Talep bulunamadı.")} {tickets.length===50&&t("Liste ilk 50 sonuçla sınırlıdır.")}</p>{tickets.map(ticket=><TicketView key={ticket.id} ticket={ticket} admin={admin} onUpdated={()=>void load()}/>)}</>}
 </div></section>;
}
