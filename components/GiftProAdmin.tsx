"use client";
import {useState} from "react";
export function GiftProAdmin({enabled}:{enabled:boolean}){
 const [userId,setUserId]=useState(""),[days,setDays]=useState(""),[amount,setAmount]=useState(""),[action,setAction]=useState<"grant"|"revoke">("grant"),[confirm,setConfirm]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 async function submit(e:React.FormEvent){
  e.preventDefault();if(busy||!confirm||(action==="grant"&&!enabled))return;
  setBusy(true);setMessage("");
  try{
   const r=await fetch("/api/admin/gift-pro",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(action==="grant"?{action,userId:userId.trim(),days:Number(days),amount:Number(amount),confirm:true}:{action,userId:userId.trim(),confirm:true})});
   const payload=await r.json().catch(()=>null);
   const messages:Record<string,string>={
    unauthorized:"Ana yönetici oturumu doğrulanamadı. Yeniden giriş yapın.",
    invalid_origin:"Site adresi doğrulanamadı. NEXT_PUBLIC_APP_URL ayarını kontrol edin.",
    invalid_request:"Kullanıcı UUID, süre, bütçe veya onay geçersiz.",
    target_admin:"Bu hesap yönetici listesinde bulunuyor. Hediye Pro yalnızca normal hesaplara tanımlanabilir.",
    gift_feature_disabled:"Hediye Pro kapalı veya ödeme ortamı test modunda.",
    gift_action_conflict:"Hesap bulunamadı, zaten etkin hediye var veya iptal edilecek hediye yok.",
    gift_store_unavailable:"Hediye veritabanı işlemi başarısız. Sunucu yöneticisi RPC kayıtlarını kontrol etmeli."
   };
   const code=typeof payload?.error==="string"&&Object.prototype.hasOwnProperty.call(messages,payload.error)?payload.error:null;
   setMessage(r.ok&&payload?.ok===true?"İşlem tamamlandı.":code?messages[code]+" ("+r.status+")":"İşlem doğrulanamadı (HTTP "+r.status+").");
  }catch{setMessage("İşlem doğrulanamadı. Tekrar göndermeden önce durumu kontrol edin.")}
  finally{setConfirm(false);setBusy(false)}
 }
 return <section id="gift-pro" className="n51-section"><div className="n51-card"><h2>Hediye Pro · hesap yönetimi</h2><p>Yalnızca ana yönetici. Ödeme ve yönetici yetkisi oluşturmaz. Hediye kullanımı işletmenin sağlayıcı maliyetine yansıyabilir. Mevcut günlük kotalar da geçerlidir.</p>
 {!enabled&&<p role="status">Hediye tanımlama kapalı; veritabanı kurulumu ve açık sistem etkinleştirmesi gerekli.</p>}
 <form onSubmit={submit} style={{display:"grid",gap:12,maxWidth:480}}>
 <label>İşlem <select value={action} onChange={e=>{setAction(e.target.value==="revoke"?"revoke":"grant");setConfirm(false)}}><option value="grant">Hediye tanımla</option><option value="revoke">Hediyeyi iptal et</option></select></label>
 <label>Kullanıcı UUID <input required value={userId} onChange={e=>{setUserId(e.target.value);setConfirm(false)}} maxLength={36} placeholder="Kullanıcı kimliği"/></label>
 {action==="grant"&&<><label>Süre <select required value={days} onChange={e=>{setDays(e.target.value);setConfirm(false)}}><option value="">Süre seçin</option><option value="7">7 gün</option><option value="30">30 gün</option></select></label>
 <label>Toplam hediye kullanım bütçesi <select required value={amount} onChange={e=>{setAmount(e.target.value);setConfirm(false)}}><option value="">Bütçe seçin</option><option value="500000">0,50 USD</option><option value="1000000">1 USD</option><option value="2000000">2 USD</option></select></label></>}
 <label><input type="checkbox" checked={confirm} onChange={e=>setConfirm(e.target.checked)}/> {action==="grant"?"Bu hesaba seçilen süre ve toplam bütçeyi tanımlamayı onaylıyorum.":"Bu hesabın etkin hediyesini iptal etmeyi onaylıyorum."}</label>
 <button type="submit" disabled={busy||!confirm||(action==="grant"&&(!enabled||!days||!amount))}>{busy?"İşleniyor…":action==="grant"?"Onayla ve tanımla":"Onayla ve iptal et"}</button>
 </form>{message&&<p role="status">{message}</p>}</div></section>
}
