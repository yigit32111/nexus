"use client";
import {useEffect,useState} from "react";
type State={configured:boolean;access:{enabled:boolean;enabledUntil:string|null;lastStatus:string|null;lastRunAt:string|null;lastCompletedAt:string|null}|null};
export function DeveloperAccess(){
 const [state,setState]=useState<State|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 async function refresh(){try{const r=await fetch("/api/admin/developer-access",{cache:"no-store"});if(!r.ok)throw Error();setState(await r.json());}catch{setMessage("Geliştirici yetki durumu alınamadı.");}}
 useEffect(()=>{void refresh();},[]);
 async function setEnabled(enabled:boolean,minutes:15|1440=15){
  if(busy)return;setBusy(true);setMessage("");
  try{const r=await fetch("/api/admin/developer-access",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(enabled?{enabled,minutes}:{enabled})});const data=await r.json();if(!r.ok){setMessage("İşlem başarısız: "+(data.error??"unknown"));return;}setState(data);setMessage(enabled?`${minutes===1440?"24 saatlik":"15 dakikalık"} geliştirici izni verildi.`:"Yeni test izinleri iptal edildi.");}catch{setMessage("Yetki değiştirilemedi.");}finally{setBusy(false);}
 }
 return <section className="n51-card"><h2>Developer Admin Engine · Sınırlı yetki</h2>
 <p>OAuth doğrulanmış geliştiriciye sabit testler, toplu sistem göstergeleri ve yönetim işlemlerinin önizlemesi için süreli erişim sağlar. Kullanıcı silme, ödeme veya kredi değişikliği yapmaz; API anahtarlarını, kullanıcı verilerini ve terminali açmaz.</p>
 <p>OAuth: {state?state.configured?"Yapılandırıldı":"Henüz yapılandırılmadı":"—"} · Yetki: {state?.access?.enabled?"Açık":"Kapalı"}</p>
 {state?.access?.enabledUntil&&state.access.enabled&&<p>Geçerlilik sonu: {new Date(state.access.enabledUntil).toLocaleString("tr-TR")}</p>}
 <p>Son test: {state?.access?.lastStatus??"—"}</p>
 <button type="button" disabled={busy||!state?.configured} onClick={()=>void setEnabled(true)}>15 dakika izin ver</button>{" "}
 <button type="button" disabled={busy||!state?.configured} onClick={()=>void setEnabled(true,1440)}>24 saat izin ver</button>{" "}
 <button type="button" disabled={busy} onClick={()=>void setEnabled(false)}>Yetkiyi iptal et</button>{" "}
 <button type="button" disabled={busy} onClick={()=>void refresh()}>Durumu yenile</button>
 {message&&<p role="status">{message}</p>}</section>;
}
