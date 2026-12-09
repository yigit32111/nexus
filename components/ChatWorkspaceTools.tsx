"use client";
import {Upload} from "lucide-react";
type Project={id:string;name:string};
type ProjectToolsProps={
 projects:readonly Project[];
 filter:string;
 activeProjectId?:string;
 hasActiveChat:boolean;
 busy:boolean;
 onFilter:(id:string)=>void;
 onAssign:(id:string)=>void;
};
export function ChatProjectTools({projects,filter,activeProjectId,hasActiveChat,busy,onFilter,onAssign}:ProjectToolsProps){
 if(!projects.length)return null;
 return <div className="project-tools">
  <select aria-label="Sohbet proje filtresi" value={filter} onChange={e=>onFilter(e.target.value)}>
   <option value="">Tüm sohbetler</option>
   {projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
  </select>
  {hasActiveChat&&<select aria-label="Aktif sohbetin projesi" disabled={busy} value={activeProjectId||""} onChange={e=>onAssign(e.target.value)}>
   <option value="">Projeye bağla</option>
   {projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
  </select>}
 </div>;
}
export function ChatFileDropOverlay({visible}:{visible:boolean}){
 if(!visible)return null;
 return <div className="drag-overlay"><div className="drag-overlay-card">
  <Upload size={28}/><b>Dosyaları buraya bırak</b><span>PDF, TXT, PNG, JPG veya WEBP ekleyebilirsin</span>
 </div></div>;
}
