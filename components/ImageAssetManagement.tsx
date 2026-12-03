"use client";
import {useState} from "react";
import {IMAGE_DELETE_CONFIRMATION} from "../lib/providers/image-delete-flow";
import type {ImageInventoryRow} from "../lib/providers/image-management";
type Inventory={assets:ImageInventoryRow[];deleteEnabled:boolean};
const labels={reserved:"Rezervasyon",stored:"Kayıtlı",orphaned:"Referanssız",deleting:"Silme doğrulaması bekliyor"};
export function ImageAssetManagement(){
 const [inventory,setInventory]=useState<Inventory|null>(null),[busy,setBusy]=useState(false),[selected,setSelected]=useState<string|null>(null),[confirmed,setConfirmed]=useState(false),[notice,setNotice]=useState("");
 async function refresh(){
  setBusy(true);setNotice("");setSelected(null);setConfirmed(false);
  try{
   const response=await fetch("/api/admin/image-assets",{cache:"no-store"});
   if(!response.ok)throw Error("inventory");
   setInventory(await response.json());
  }catch{setInventory(null);setNotice("Görsel envanteri alınamadı.");}finally{setBusy(false);}
 }
 async function remove(){
  if(busy||!selected||!confirmed||!inventory?.deleteEnabled||!inventory.assets.some(a=>a.assetId===selected&&a.canDelete))return;
  setBusy(true);setNotice("");
  try{
   const response=await fetch("/api/admin/image-assets",{method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",body:JSON.stringify({assetId:selected,confirmation:IMAGE_DELETE_CONFIRMATION})});
   const result=await response.json();
   if(response.ok&&result.result==="deleted"){
    setInventory(old=>old?{...old,assets:old.assets.filter(a=>a.assetId!==selected)}:null);
    setNotice("Dosyanın kaldırıldığı doğrulandı.");
   }else{
    setInventory(null);
    setNotice(response.status===409?"Görselin silinmesine izin verilmedi; envanteri yenile.":"Silme sonucu doğrulanamadı. Tekrar denemeden önce envanteri yenile.");
   }
  }catch{setInventory(null);setNotice("İşlem sonucu doğrulanamadı; envanteri yenile.");}
  finally{setSelected(null);setConfirmed(false);setBusy(false);}
 }
 return <section className="n51-section"><div className="n51-card" style={{display:"grid",gap:12}}>
  <h2>Özel görsel envanteri</h2>
  <p>Yalnızca hesabına ait depolama kayıtları gösterilir. Otomatik silme yapılmaz.</p>
  <button type="button" disabled={busy} onClick={()=>void refresh()}>Envanteri yenile</button>
  {notice&&<p role="status">{notice}</p>}
  {inventory&&<>
   <p>{inventory.assets.length} kayıt · Silme {inventory.deleteEnabled?"etkin":"kapalı"}</p>
   {!inventory.assets.length&&<p>Henüz kayıtlı görsel yok.</p>}
   <ul>{inventory.assets.map(a=><li key={a.assetId} style={{marginBottom:12}}>
    <span>{labels[a.state]} · {(a.bytes/1024).toFixed(1)} KB · {a.complete?a.references+" referans":"Referans sayısı doğrulanamadı"}</span>
    <br/><code>{a.assetId}</code>
    {inventory.deleteEnabled&&a.canDelete&&<button type="button" disabled={busy} onClick={()=>{setSelected(a.assetId);setConfirmed(false);}}>Silme isteği</button>}
   </li>)}</ul>
   {selected&&<div style={{display:"grid",gap:8}}>
    <p>Bu işlem dosyayı kalıcı olarak kaldırır. Çevrimdışı sohbet kopyalarındaki görsel bağlantıları da çalışmayabilir.</p>
    <label><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/> Seçilen görselin her yerden kalıcı olarak kaldırılmasını onaylıyorum.</label>
    <button type="button" disabled={busy||!confirmed} onClick={()=>void remove()}>Kalıcı olarak sil</button>
    <button type="button" disabled={busy} onClick={()=>{setSelected(null);setConfirmed(false);}}>Vazgeç</button>
   </div>}
  </>}
 </div></section>;
}
