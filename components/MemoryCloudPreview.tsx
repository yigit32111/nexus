"use client";
import {useEffect,useRef,useState} from "react";
import type {MemoryItem} from "../types/nexus";
import type {MemorySnapshot} from "../lib/workspace/memory-snapshot";
import {loadMemorySnapshot,saveMemorySnapshot} from "../lib/workspace/memory-snapshot-client";
import {parseMemoryRecords} from "../lib/workspace/memory-snapshot";

type Phase="idle"|"loading"|"ready"|"saving"|"disabled"|"error";
export function MemoryCloudPreview({accountId,records}:{accountId:string;records:MemoryItem[]}){
 const [phase,setPhase]=useState<Phase>("idle");
 const [snapshot,setSnapshot]=useState<MemorySnapshot|null>(null);
 const [notice,setNotice]=useState("");
 const request=useRef<AbortController|null>(null);
 useEffect(()=>()=>{request.current?.abort();},[]);
 async function reload(){
  if(request.current)return;
  const controller=new AbortController();request.current=controller;
  setSnapshot(null);setNotice("");setPhase("loading");
  try{
   const result=await loadMemorySnapshot(accountId,controller.signal);
   if(controller.signal.aborted)return;
   if(result.ok){setSnapshot(result.value);setPhase("ready");}
   else{setPhase(result.reason==="disabled"?"disabled":"error");setNotice(result.reason==="disabled"?"Kalıcı hafıza önizlemesi henüz etkin değil.":"Bulut hafızası doğrulanamadı. Mevcut kayıtlar değiştirilmedi.");}
  }finally{if(request.current===controller)request.current=null;}
 }
 async function write(clear:boolean){
  if(request.current||phase!=="ready"||!snapshot)return;
  if(clear?snapshot.revision===0:snapshot.revision!==0)return;
  const next=clear?[]:parseMemoryRecords(records);
  if(next===null){setNotice("Mevcut kayıt biçimi aktarım için uygun değil. Hiçbir kayıt değiştirilmedi.");return;}
  if(!clear&&!next.length){setNotice("Aktarılacak kayıt yok.");return;}
  if(!window.confirm(clear?"Yalnızca kalıcı bulut önizleme kopyası temizlensin mi? Mevcut hafıza kayıtları ve sohbetler silinmez.":"Mevcut hafıza kayıtlarını hesabına bağlı ayrı bir bulut önizleme kopyasına aktarmak istiyor musun? Bu kopya henüz sohbetlerde kullanılmaz."))return;
  const controller=new AbortController();request.current=controller;
  setNotice("");setPhase("saving");
  try{
   const result=await saveMemorySnapshot(accountId,{revision:snapshot.revision,records:next},controller.signal);
   if(controller.signal.aborted)return;
   if(result.ok){setSnapshot({revision:result.value,records:next});setPhase("ready");setNotice(clear?"Bulut önizleme kopyası temizlendi.":"Önizleme kopyası kaydedildi.");}
   else{setSnapshot(null);setPhase("error");setNotice("İşlem sonucu doğrulanamadı veya sürüm değişti. Yeniden yazmadan önce bulut durumunu kontrol et.");}
  }finally{if(request.current===controller)request.current=null;}
 }
 const busy=phase==="loading"||phase==="saving";
 return <section className="memory-panel" aria-labelledby="memory-cloud-preview-title">
  <h3 id="memory-cloud-preview-title">Kalıcı hafıza — önizleme</h3>
  <p>Bu ayrı kopya otomatik senkronize edilmez ve sohbetlerde kullanılmaz. Mevcut hafızayı silmek bulut önizleme kopyasını silmez; bu kopyayı buradan ayrıca temizleyebilirsin.</p>
  <div className="memory-actions">
   <button type="button" disabled={busy||!accountId} onClick={()=>void reload()}>{phase==="loading"?"Kontrol ediliyor…":"Bulut durumunu kontrol et"}</button>
   {phase==="ready"&&snapshot?.revision===0&&<button type="button" disabled={!records.length} onClick={()=>void write(false)}>İlk kopyayı oluştur</button>}
   {phase==="ready"&&snapshot&&snapshot.revision>0&&<button type="button" className="memory-remove" onClick={()=>void write(true)}>Bulut kopyasını temizle</button>}
  </div>
  {snapshot&&phase==="ready"&&<p role="status">{snapshot.revision===0?"Henüz bulut kopyası yok.":`Bulut sürümü: ${snapshot.revision} · ${snapshot.records.length} kayıt`}</p>}
  {notice&&<p role="status">{notice}</p>}
 </section>;
}
