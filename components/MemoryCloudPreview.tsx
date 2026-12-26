"use client";
import {deletionGroup} from "../lib/workspace/memory-lifecycle";

import {useCallback,useEffect,useRef,useState} from "react";
import type {MemoryCategory,MemoryItem} from "../types/nexus";
import type {MemorySnapshot} from "../lib/workspace/memory-snapshot";
import {loadMemorySnapshot,saveMemorySnapshot} from "../lib/workspace/memory-snapshot-client";
import {parseMemoryRecords} from "../lib/workspace/memory-snapshot";
import {addMemoryRecord,approveMemoryRecord,editMemoryRecord,memoryConflicts} from "../lib/workspace/memory-records";
import {acceptsMemoryRevision,canRefreshMemory,MEMORY_REFRESH_INTERVAL_MS} from "../lib/workspace/memory-refresh";

type Phase="idle"|"loading"|"ready"|"saving"|"disabled"|"error";
const categories:MemoryCategory[]=["Profil","Tercih","Hedef","Proje","Diğer"];
export function MemoryCloudPreview({accountId,records,recall,onRecall,off}:{off:boolean;accountId:string;records:MemoryItem[];recall:boolean;onRecall:(enabled:boolean)=>void}){
 const [phase,setPhase]=useState<Phase>("idle");
 const [snapshot,setSnapshot]=useState<MemorySnapshot|null>(null);
 const [notice,setNotice]=useState("");
 const [draft,setDraft]=useState("");
 const [edit,setEdit]=useState<{id:string;text:string}|null>(null);
 const [category,setCategory]=useState<MemoryCategory>("Diğer");
 const request=useRef<AbortController|null>(null);
 const highestRevision=useRef(0),lastRead=useRef(0);
 const [autoRefresh,setAutoRefresh]=useState(false);
 useEffect(()=>()=>{request.current?.abort();},[]);
 const reload=useCallback(async()=>{
  if(request.current)return;
  const controller=new AbortController();request.current=controller;
  lastRead.current=Date.now();
  setSnapshot(null);setEdit(null);setNotice("");setPhase("loading");
  try{
   const result=await loadMemorySnapshot(accountId,controller.signal);
   if(controller.signal.aborted)return;
   if(result.ok){
    if(!acceptsMemoryRevision(highestRevision.current,result.value.revision)){setPhase("error");setNotice("Eski bulut sürümü reddedildi. Durumu tekrar kontrol et.");return;}
    highestRevision.current=result.value.revision;setSnapshot(result.value);setPhase("ready");
   }
   else{setPhase(result.reason==="disabled"?"disabled":"error");setNotice(result.reason==="disabled"?"Kalıcı hafıza önizlemesi henüz etkin değil.":"Bulut hafızası doğrulanamadı. Mevcut kayıtlar değiştirilmedi.");}
  }finally{if(request.current===controller)request.current=null;}
 },[accountId]);
 useEffect(()=>{
  if(!autoRefresh||phase!=="ready"||edit)return;
  const refresh=()=>{if(canRefreshMemory({ready:true,visible:document.visibilityState==="visible",inFlight:request.current!==null,now:Date.now(),lastRead:lastRead.current}))void reload();};
  const timer=window.setInterval(refresh,MEMORY_REFRESH_INTERVAL_MS);
  window.addEventListener("focus",refresh);document.addEventListener("visibilitychange",refresh);
  return ()=>{window.clearInterval(timer);window.removeEventListener("focus",refresh);document.removeEventListener("visibilitychange",refresh);};
 },[autoRefresh,phase,reload,edit]);
 async function write(next:MemoryItem[],confirmation:string,success:string){
  if(request.current||phase!=="ready"||!snapshot)return false;
  if(!window.confirm(confirmation))return false;
  const controller=new AbortController();request.current=controller;
  setNotice("");setPhase("saving");
  try{
   const result=await saveMemorySnapshot(accountId,{revision:snapshot.revision,records:next},controller.signal);
   if(controller.signal.aborted)return false;
   if(result.ok){setEdit(null);highestRevision.current=result.value;lastRead.current=Date.now();setSnapshot({revision:result.value,records:next});setPhase("ready");setNotice(success);return true;}
   setEdit(null);setSnapshot(null);setPhase("error");setNotice("İşlem sonucu doğrulanamadı veya sürüm değişti. Yeniden yazmadan önce bulut durumunu kontrol et.");return false;
  }finally{if(request.current===controller)request.current=null;}
 }
 async function importFirst(){
  if(!snapshot||snapshot.revision!==0)return;
  const next=parseMemoryRecords(records);
  if(!next?.length){setNotice("Aktarılabilecek geçerli kayıt yok.");return;}
  await write(next,"Mevcut hafıza kayıtlarından ayrı bir bulut kopyası oluşturulsun mu?","Bulut kopyası oluşturuldu.");
 }
 async function add(){
  if(off)return;
  if(!snapshot||edit||!draft.trim())return;
  const next=addMemoryRecord(snapshot.records,{id:crypto.randomUUID(),text:draft,category,approved:true,createdAt:Date.now()});
  if(next===snapshot.records){setNotice("Kayıt eklenemedi: kapasite, tekrar veya çelişki kontrolü.");return;}
  if(await write(next,"Yeni bilgi kalıcı bulut hafızasına kaydedilsin mi?","Yeni bilgi kaydedildi."))setDraft("");
 }
 async function saveEdit(){
  if(!snapshot||!edit)return;
  const next=editMemoryRecord(snapshot.records,edit.id,edit.text);
  if(next===snapshot.records){setNotice("Kayıt değiştirilemedi: aynı bilgi veya çelişki olabilir.");return;}
  await write(next,"Bulut hafıza kaydı güncellensin mi?","Bulut kaydı güncellendi.");
 }
 async function approve(id:string){
  if(!snapshot)return;
  const next=approveMemoryRecord(snapshot.records,id);
  if(next===snapshot.records){setNotice("Kayıt onaylanamadı: tekrar veya çelişki kontrolü.");return;}
  await write(next,"Bu öneri sohbetlerde kullanılabilsin mi?","Bulut önerisi onaylandı.");
 }
 const busy=phase==="loading"||phase==="saving";
 return <section className="memory-panel" aria-labelledby="memory-cloud-preview-title">
  <h3 id="memory-cloud-preview-title">Kalıcı bulut hafızası</h3>
  <p>Bulut kayıtları diğer cihazlardan güncellenebilir; otomatik yenileme yalnızca açık hafıza ekranında çalışır. Eski kayıtlar otomatik aktarılmaz. Bulut hafızası seçilirse uygun sohbetlerde yalnızca buradaki onaylı kayıtlar kullanılır; eski hafıza ve diğer sohbetlerden otomatik geri çağırma devre dışı kalır. Açık sohbetin mesajları ayrı bağlamdır.</p>
  <label className="memory-toggle"><span><b>Sohbetlerde bulut hafızasını kullan</b><small>Hafıza modu kapalıysa kullanılmaz. İlgili bilgiler yanıt üretimi için seçili modele iletilir.</small></span>
   <input type="checkbox" checked={recall} disabled={!recall&&(phase!=="ready"||!snapshot)} onChange={e=>onRecall(e.target.checked)}/>
  </label>
  <label className="memory-toggle"><span><b>Açık ekranda bulut kayıtlarını otomatik yenile</b><small>30 saniyede bir veya ekrana dönünce güncel kayıtları oku. Otomatik yazma yapılmaz.</small></span><input type="checkbox" checked={autoRefresh} disabled={!autoRefresh&&phase!=="ready"} onChange={e=>setAutoRefresh(e.target.checked)}/></label>
  <p>Mevcut hafızayı silmek bulut kopyasını silmez; buradan ayrıca yönetebilirsin. Bulut seçimini kapatırsan eski hafıza yeniden kullanılabilir.</p>
  <div className="memory-actions">
   <button type="button" disabled={busy||!accountId||Boolean(edit)} onClick={()=>void reload()}>{phase==="loading"?"Kontrol ediliyor…":"Bulut durumunu kontrol et"}</button>
   {phase==="ready"&&snapshot?.revision===0&&<button type="button" disabled={off||!records.length||Boolean(edit)} onClick={()=>void importFirst()}>İlk kopyayı oluştur</button>}
   {phase==="ready"&&snapshot&&snapshot.records.length>0&&<button type="button" className="memory-remove" disabled={Boolean(edit)} onClick={()=>void write([],"Yalnızca bulut hafızası temizlensin mi? Mevcut sohbetler ve eski hafıza ayrı kalır.","Bulut hafızası temizlendi.")}>Bulut kopyasını temizle</button>}
  </div>
  {snapshot&&phase==="ready"&&<>
   <p role="status">{snapshot.revision===0?"Henüz bulut kopyası yok.":`Bulut sürümü: ${snapshot.revision} · ${snapshot.records.length} kayıt`}</p>
   <form className="memory-form" onSubmit={e=>{e.preventDefault();void add();}}>
    <label className="memory-new-text"><span>Yeni bulut kaydı</span><input value={draft} maxLength={240} onChange={e=>setDraft(e.target.value)}/></label>
    <label><span>Kategori</span><select value={category} onChange={e=>setCategory(e.target.value as MemoryCategory)}>{categories.map(c=><option key={c}>{c}</option>)}</select></label>
    <button type="submit" disabled={off||!draft.trim()||Boolean(edit)}>Ekle</button>
   </form>
   <div className="memory-records">{snapshot.records.map(item=><article className="memory-entry" key={item.id}><div className="memory-entry-main"><span className="memory-category">{item.category} · {item.approved?"Onaylı":"Öneri"}</span>{edit?.id===item.id?<input aria-label="Bulut kayıt metni" className="memory-edit" maxLength={240} value={edit.text} onChange={e=>setEdit({...edit,text:e.target.value})}/>:<p>{item.text}</p>}</div>
    {memoryConflicts(snapshot.records,item).length>0&&<p role="status">Başka bir onaylı bulut kaydıyla çelişiyor.</p>}
    <div className="memory-actions">{edit?.id===item.id?<><button type="button" disabled={!edit.text.trim()} onClick={()=>void saveEdit()}>Kaydet</button><button type="button" onClick={()=>setEdit(null)}>Vazgeç</button></>:<>
    {!item.approved&&<button type="button" disabled={off||Boolean(edit)||memoryConflicts(snapshot.records,item).length>0} onClick={()=>void approve(item.id)}>Onayla</button>}
    <button type="button" disabled={Boolean(edit)} onClick={()=>setEdit({id:item.id,text:item.text})}>Düzenle</button>
    <button type="button" className="memory-remove" disabled={Boolean(edit)} onClick={()=>{
      const group=deletionGroup(snapshot.records,item.id);
      void write(group.length===1?snapshot.records.filter(r=>r.id!==item.id):snapshot.records.filter(r=>!group.includes(r.id)),group.length>1?("Önceki sürümler dahil "+group.length+" bulut kaydı silinsin mi?"):"Bu bulut kaydı silinsin mi?","Bulut kaydı silindi.");
    }}>Sil</button></>}</div></article>)}</div>
  </>}
  {notice&&<p role="status">{notice}</p>}
 </section>;
}
