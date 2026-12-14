"use client";
import {Briefcase,MessageCircle} from "lucide-react";
import {useInterfaceLanguage} from "./InterfaceLanguage";
import type {WorkspaceArea} from "../lib/workspace/student-workspace";
import s from "./StudentWorkspaceNav.module.css";
export function StudentWorkspaceNav({area,onAreaChange}:{area:WorkspaceArea;onAreaChange:(area:WorkspaceArea)=>void}){
 const {language}=useInterfaceLanguage(),en=language==="en";
 return <div className={s.bar}><div className={s.switcher} role="group" aria-label={en?"Workspace area":"Çalışma alanı seçimi"}>
 <button type="button" aria-pressed={area==="chat"} onClick={()=>onAreaChange("chat")}><MessageCircle size={16}/>{en?"Chat":"Sohbet"}</button>
 <button type="button" aria-pressed={area==="work"} onClick={()=>onAreaChange("work")}><Briefcase size={16}/>{en?"Work":"Çalışma"}</button>
 </div></div>
}
