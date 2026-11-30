"use client";
import {useEffect,useState} from "react";
type State={configured:boolean;access:{enabled:boolean;enabledUntil:string|null;lastStatus:string|null;lastRunAt:string|null;lastCompletedAt:string|null}|null};
export function DeveloperAccess(){
 const [state,setState]=useState<State|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 async function refresh(){try{const r=await fetch("/api/admin/developer-access",{cache:"no-store"});if(!r.ok)throw Error();setState(await r.json());}catch{setMessage("Geliştirici yetki durumu alınamadı.");}}
 useEffect(()=>{void refresh();},[]);
 async function setEnabled(enabled:boolean){
  if(busy)return;setBusy(true);setMessage("");
  try{const r=await fetch("/api/admin/developer-access",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({enabled})});const data=await r.json();if(!r.ok){setMessage("İşlem başarısız: "+(data.error??"unknown"));return;}setState(data);setMessage(enabled?"15 dakikalık sabit test izni verildi.":"Yeni test izinleri iptal edildi.");}catch{setMessage("Yetki değiştirilemedi.");}finally{setBusy(false);}
 }
 return <section className="n51-card"><h2>Developer Access Engine</h2>
 <p>OAuth doğrulanmış, belirli geliştirici kimliğine yalnızca kurgusal gerçek embedding benchmark yetkisi verir. Kullanıcı belgeleri, terminal, ödeme veya yönetici verileri dahil değildir.</p>
 <p>OAuth: {state?state.configured?"Yapılandırıldı":"Henüz yapılandırılmadı":"—"} · Yetki: {state?.access?.enabled?"Açık":"Kapalı"}</p>
 {state?.access?.enabledUntil&&state.access.enabled&&<p>Geçerlilik sonu: {new Date(state.access.enabledUntil).toLocaleString("tr-TR")}</p>}
 <p>Son test: {state?.access?.lastStatus??"—"}</p>
 <button type="button" disabled={busy||!state?.configured} onClick={()=>void setEnabled(true)}>15 dakika test izni ver</button>{" "}
 <button type="button" disabled={busy} onClick={()=>void setEnabled(false)}>Yetkiyi iptal et</button>{" "}
 <button type="button" disabled={busy} onClick={()=>void refresh()}>Durumu yenile</button>
 {message&&<p role="status">{message}</p>}</section>;
}
