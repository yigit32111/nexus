"use client";
import Link from "next/link";
import { Briefcase, MessageCircle } from "lucide-react";
import { useInterfaceLanguage } from "./InterfaceLanguage";
import { areaStarters, type WorkspaceArea } from "../lib/workspace/student-workspace";
import s from "./StudentWorkspaceNav.module.css";

type Props={area:WorkspaceArea;onAreaChange:(area:WorkspaceArea)=>void;onPrompt:(prompt:string)=>void;onFile:()=>void;imageEnabled:boolean;busy:boolean};
export function StudentWorkspaceNav({area,onAreaChange,onPrompt,onFile,imageEnabled,busy}:Props){
 const {language}=useInterfaceLanguage();
 const en=language==="en";
 return <div className={s.bar}>
  <div className={s.switcher} role="group" aria-label={en?"Workspace area":"Çalışma alanı seçimi"}>
   <button type="button" aria-pressed={area==="chat"} onClick={()=>onAreaChange("chat")}><MessageCircle size={16}/>{en?"Chat":"Sohbet"}</button>
   <button type="button" aria-pressed={area==="work"} onClick={()=>onAreaChange("work")}><Briefcase size={16}/>{en?"Work":"Çalışma"}</button>
  </div>
  {area==="work"&&<div className={s.actions}>
    <select aria-label={en?"Learning tools":"Öğrenme araçları"} value="" disabled={busy} onChange={e=>{const item=areaStarters("work",language,imageEnabled).find(x=>x.id===e.target.value);if(!item)return;onPrompt(item.prompt);if(item.action==="file")onFile();}}>
     <option value="" disabled>{en?"Learning tools":"Öğrenme araçları"}</option>
     {areaStarters("work",language,imageEnabled).map(item=><option key={item.id} value={item.id}>{item.title}</option>)}
    </select>
    <Link href="/workspace#pdf-reader" prefetch={false}>{en?"PDF reader":"PDF okuyucu"}</Link>
    <Link href="/workspace#study" prefetch={false}>{en?"Study lab":"Öğrenme laboratuvarı"}</Link>
    <Link href="/workspace" prefetch={false}>{en?"All work tools":"Tüm araçlar"}</Link>
  </div>}
 </div>;
}
