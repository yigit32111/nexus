"use client";
import {useState} from "react";
import type {LaunchCheck,CheckState} from "../lib/billing/commercial-readiness";
type Report={checks:LaunchCheck[];summary:{pass:number;blocked:number;unknown:number;review:number;total:number};subscriptions:number|null;checkoutCurrentlyEnabled:boolean;checkedAt:string};
const labels:Record<CheckState,string>={pass:"Kontrol geçti",blocked:"Eksik",unknown:"Doğrulanamadı",review:"İnceleme gerekli"};
export function CommercialReadiness(){
 const [report,setReport]=useState<Report|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 async function check(){
  if(busy)return;setBusy(true);setError("");setReport(null);
  try{
   const res=await fetch("/api/admin/commercial-readiness",{cache:"no-store"});
   if(!res.ok)throw Error("unavailable");
   setReport(await res.json());
  }catch{setError("Satış hazırlığı kontrol edilemedi.");}finally{setBusy(false);}
 }
 return <section id="commercial-readiness" className="n51-section"><div className="n51-card">
 <h2>Commercial Readiness · Satışa hazırlık</h2>
 <p>Salt okunur kontrol. Ödeme başlatmaz, kullanıcı kredilerini değiştirmez ve satışa açma onayı değildir.</p>
 <button type="button" disabled={busy} onClick={()=>void check()}>{busy?"Kontrol ediliyor…":"Hazırlığı kontrol et"}</button>
 {error&&<p role="alert">{error}</p>}
 {report&&<>
  <p role="status">{report.summary.pass}/{report.summary.total} kontrol geçti · {report.summary.blocked} eksik · {report.summary.unknown} doğrulanamadı · {report.summary.review} inceleme</p>
  <p>Etkin ücretli/deneme aboneliği: {report.subscriptions??"Doğrulanamadı"} · Ödeme akışı: {report.checkoutCurrentlyEnabled?"Yapılandırmaya göre kullanılabilir (test veya canlı)":"Kapalı veya doğrulanamadı"}</p>
  <p><small>Son kontrol: {new Date(report.checkedAt).toLocaleString("tr-TR")}</small></p>
  <div style={{display:"grid",gap:10}}>{report.checks.map(c=><div key={c.id} className="system-info-row"><strong>{c.label} · {labels[c.state]}</strong><p>{c.detail}</p></div>)}</div>
  <p><strong>Satışa hazır kararı otomatik verilmez.</strong> Uçtan uca testler ve sorumlu işletme yetkilisinin incelemesi gereklidir.</p>
 </>}
 </div></section>;
}
