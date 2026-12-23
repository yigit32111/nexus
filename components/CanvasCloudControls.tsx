"use client";
import {useEffect,useRef,useState} from "react";
import {CloudDownload,CloudUpload,Trash2} from "lucide-react";
import type {CanvasDoc} from "../types/nexus";
import {useInterfaceLanguage} from "./InterfaceLanguage";
import {matchesCanvasCopy,readCanvasCloud,writeCanvasCloud} from "../lib/workspace/canvas-cloud-client";
import type {CanvasCloudSnapshot} from "../lib/workspace/canvas-cloud";
type Props={accountId:string;doc:CanvasDoc;onLoad:(doc:CanvasDoc)=>boolean;onNotify:(message:string)=>void};
export function CanvasCloudControls({accountId,doc,onLoad,onNotify}:Props){
 const {language}=useInterfaceLanguage();
 const label=(tr:string,en:string)=>language==="en"?en:tr;
 const [snapshot,setSnapshot]=useState<CanvasCloudSnapshot|null>(null);
 const [busy,setBusy]=useState(false);
 const operation=useRef<AbortController|null>(null),currentDoc=useRef(doc);
 currentDoc.current=doc;
 useEffect(()=>()=>{operation.current?.abort();operation.current=null;},[]);
 function start(){if(operation.current)return null;const controller=new AbortController();operation.current=controller;setBusy(true);return controller;}
 function finish(controller:AbortController){if(operation.current===controller){operation.current=null;setBusy(false);}}
 function error(reason:string){
  // A failed response can follow a successful write. Check the server before
  // offering another overwrite or deletion with a potentially stale revision.
  setSnapshot(null);
  if(reason==="conflict")onNotify(label("Bulut sürümü değişti. Yerel düzenlemelerin korundu. Durumu yeniden kontrol et.","The cloud copy changed. Local edits are intact. Check again."));
  else if(reason==="disabled")onNotify(label("Canvas bulut özelliği etkin değil.","Canvas cloud storage is disabled."));
  else onNotify(label("Bulut işlemi doğrulanamadı. Yerel düzenlemelerin korundu.","Could not verify the cloud operation. Local edits are intact."));
 }
 async function read(restore:boolean){
  const controller=start();if(!controller)return;
  const original=currentDoc.current;
  try{
   const result=await readCanvasCloud(accountId,AbortSignal.any([controller.signal,AbortSignal.timeout(12000)]));
   if(controller.signal.aborted)return;
   if(!result.ok){error(result.reason);return;}
   setSnapshot(result.value);
   if(!restore){onNotify(result.value.doc?label("Bulut kopyası mevcut.","Cloud copy available."):label("Bulut kopyası yok.","No cloud copy."));return;}
   if(!result.value.doc){onNotify(label("Geri yüklenecek bulut kopyası yok.","No cloud copy to restore."));return;}
   if(currentDoc.current!==original){onNotify(label("Canvas değişti. Yeniden yüklemeyi seç.","Canvas changed. Choose Load again."));return;}
   if(window.confirm(label("Bu sekmedeki Canvas ve sürümleri bulut kopyasıyla değiştirilsin mi?","Replace Canvas and its version history in this tab with the cloud copy?"))
     &&onLoad(result.value.doc))onNotify(label("Bulut kopyası yüklendi.","Cloud copy loaded."));
  }finally{finish(controller);}
 }
 async function write(remove:boolean){
  if(!snapshot||operation.current||remove&&!snapshot.doc)return;
  const message=remove?label("Bulut kopyası silinsin mi? Bu sekmedeki çalışma korunur.","Delete the cloud copy? Your work in this tab will be kept.")
   :snapshot.doc?label("Mevcut bulut kopyası bu sekmedeki Canvas ile değiştirilsin mi?","Replace the cloud copy with Canvas from this tab?")
   :label("Canvas ve sürümleri hesabının özel bulut alanına kaydedilsin mi?","Save Canvas and its versions to your private cloud storage?");
  if(!window.confirm(message))return;
  const controller=start();if(!controller)return;
  const submitted=remove?null:currentDoc.current;
  try{
   const result=await writeCanvasCloud(accountId,snapshot.revision,submitted,AbortSignal.any([controller.signal,AbortSignal.timeout(12000)]));
   if(controller.signal.aborted)return;
   if(!result.ok){error(result.reason);return;}
   setSnapshot({revision:result.value,doc:submitted});
   if(!submitted)onNotify(label("Bulut kopyası silindi. Sekmedeki çalışma korundu.","Cloud copy deleted. Your work in this tab is intact."));
   else if(!matchesCanvasCopy(currentDoc.current,submitted))onNotify(label(
    "Önceki hâli kaydedildi. Son düzenlemelerin için yeniden buluta kaydet.",
    "The previous draft was saved. Save again to upload your latest edits."));
   else onNotify(label("Canvas bulut kopyası kaydedildi.","Canvas saved to the cloud."));
  }finally{finish(controller);}
 }
 const status=busy?label("Bulut işlemi…","Cloud operation…")
  :!snapshot?label("Bulut durumu kontrol edilmedi","Cloud status unchecked")
  :!snapshot.doc?label("Bulut kopyası yok","No cloud copy")
  :matchesCanvasCopy(doc,snapshot.doc)?label("Bulut kopyası mevcut","Cloud copy available")
  :label("Son bulut kopyasından farklı","Differs from last cloud copy");
 return <div className="canvas-version-bar" role="group" aria-label={label("Canvas bulut kopyası","Canvas cloud copy")}>
  <span aria-live="polite">{status}</span>
  <button type="button" disabled={busy} onClick={()=>void read(false)}>{label("Durumu kontrol et","Check status")}</button>
  <button type="button" disabled={busy} onClick={()=>void read(true)}><CloudDownload size={13}/> {label("Yükle","Load")}</button>
  <button type="button" disabled={busy||!snapshot} onClick={()=>void write(false)}><CloudUpload size={13}/> {label("Buluta kaydet","Save to cloud")}</button>
  <button type="button" disabled={busy||!snapshot?.doc} onClick={()=>void write(true)}><Trash2 size={13}/> {label("Buluttan sil","Delete cloud copy")}</button>
 </div>;
}
