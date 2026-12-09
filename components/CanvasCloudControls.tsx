"use client";
import {useEffect,useRef,useState} from "react";
import {CloudDownload,CloudUpload,Trash2} from "lucide-react";
import type {CanvasDoc} from "../types/nexus";
import {readCanvasCloud,writeCanvasCloud} from "../lib/workspace/canvas-cloud-client";
import type {CanvasCloudSnapshot} from "../lib/workspace/canvas-cloud";
type Props={accountId:string;doc:CanvasDoc;onLoad:(doc:CanvasDoc)=>void;onNotify:(message:string)=>void};
export function CanvasCloudControls({accountId,doc,onLoad,onNotify}:Props){
 const [snapshot,setSnapshot]=useState<CanvasCloudSnapshot|null>(null);
 const [busy,setBusy]=useState(false);
 const operation=useRef<AbortController|null>(null),currentDoc=useRef(doc);
 currentDoc.current=doc;
 useEffect(()=>()=>{operation.current?.abort();operation.current=null;},[]);
 function start(){if(operation.current)return null;const controller=new AbortController();operation.current=controller;setBusy(true);return controller;}
 function finish(controller:AbortController){if(operation.current===controller){operation.current=null;setBusy(false);}}
 function error(reason:string){
  if(reason==="conflict"){setSnapshot(null);onNotify("Bulut sürümü değişti. Yeniden kontrol et; yerel düzenlemelerin korundu.");}
  else if(reason==="disabled")onNotify("Canvas bulut özelliği etkin değil.");
  else onNotify("Bulut işlemi tamamlanamadı. Yerel düzenlemelerin korundu.");
 }
 async function read(restore:boolean){
  const controller=start();if(!controller)return;
  const original=currentDoc.current;
  try{
   const result=await readCanvasCloud(accountId,AbortSignal.any([controller.signal,AbortSignal.timeout(12000)]));
   if(controller.signal.aborted)return;
   if(!result.ok){error(result.reason);return;}
   setSnapshot(result.value);
   if(!restore){onNotify(result.value.doc?"Bulut kopyası mevcut.":"Bulut kopyası yok.");return;}
   if(!result.value.doc){onNotify("Geri yüklenecek bulut kopyası yok.");return;}
   if(currentDoc.current!==original){onNotify("Canvas değişti. Yeniden yüklemeyi seç.");return;}
   if(window.confirm("Bu sekmedeki Canvas içeriği bulut kopyasıyla değiştirilsin mi?")){onLoad(result.value.doc);onNotify("Bulut kopyası yüklendi.");}
  }finally{finish(controller);}
 }
 async function write(remove:boolean){
  if(!snapshot||operation.current||remove&&!snapshot.doc)return;
  const message=remove?"Bulut kopyası silinsin mi? Bu sekmedeki çalışma korunur.":snapshot.doc?"Mevcut bulut kopyası bu sekmedeki Canvas ile değiştirilsin mi?":"Canvas ve sürümleri hesabının özel bulut alanına kaydedilsin mi?";
  if(!window.confirm(message))return;
  const controller=start();if(!controller)return;
  const submitted=remove?null:currentDoc.current;
  try{
   const result=await writeCanvasCloud(accountId,snapshot.revision,submitted,AbortSignal.any([controller.signal,AbortSignal.timeout(12000)]));
   if(controller.signal.aborted)return;
   if(!result.ok){error(result.reason);return;}
   setSnapshot({revision:result.value,doc:submitted});
   onNotify(remove?"Bulut kopyası silindi. Sekmedeki çalışma korundu.":"Canvas bulut kopyası kaydedildi.");
  }finally{finish(controller);}
 }
 return <div className="canvas-version-bar" role="group" aria-label="Canvas bulut kopyası">
  <span aria-live="polite">{busy?"Bulut işlemi…":snapshot?snapshot.doc?"Bulut kopyası mevcut":"Bulut kopyası yok":"Bulut durumu kontrol edilmedi"}</span>
  <button type="button" disabled={busy} onClick={()=>void read(false)}>Durumu kontrol et</button>
  <button type="button" disabled={busy} onClick={()=>void read(true)}><CloudDownload size={13}/> Yükle</button>
  <button type="button" disabled={busy||!snapshot} onClick={()=>void write(false)}><CloudUpload size={13}/> Buluta kaydet</button>
  <button type="button" disabled={busy||!snapshot?.doc} onClick={()=>void write(true)}><Trash2 size={13}/> Buluttan sil</button>
 </div>;
}
