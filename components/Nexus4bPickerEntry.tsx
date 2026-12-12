"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {Lock} from "lucide-react";

export function Nexus4bPickerEntry(){
 const [status,setStatus]=useState<"checking"|"hidden"|"disabled"|"enabled">("checking");
 useEffect(()=>{
  const controller=new AbortController();
  void (async()=>{
   try{
    const r=await fetch("/api/nexus-4b/preview",{cache:"no-store",signal:controller.signal});
    if(!r.ok){if(!controller.signal.aborted)setStatus("hidden");return;}
    const data:unknown=await r.json();
    const enabled=data&&typeof data==="object"&&!Array.isArray(data)&&"enabled" in data?data.enabled:undefined;
    if(!controller.signal.aborted)setStatus(enabled===true?"enabled":enabled===false?"disabled":"hidden");
   }catch{if(!controller.signal.aborted)setStatus("hidden");}
  })();
  return ()=>controller.abort();
 },[]);
 if(status==="checking"||status==="hidden")return null;
 return <Link href="/nexus-4b" prefetch={false} className="model-option">
  <span className="model-brand" aria-hidden="true">NX</span>
  <div className="model-option-text"><b>NEXUS-4B RC5</b><small>{status==="enabled"?"Deneysel model testi · ayrı GPU sağlayıcısı":"Deneysel önizleme · GPU bağlantısı kapalı"}</small></div>
  {status==="disabled"&&<Lock size={14} aria-hidden="true"/>}
 </Link>;
}
