import {FolderOpen,Search,ChartNoAxesColumn,Code2,FileText,Layers,Brain,Workflow,GraduationCap,CalendarDays} from "lucide-react";

export const workspaceTools=[
 {id:"planner",label:"Çalışma planlayıcısı",description:"Ders programı ve oturum takibi.",icon:CalendarDays},
 {id:"study",label:"Öğrenme laboratuvarı",description:"Notlardan bilgi kartları ve sınav oluştur.",icon:GraduationCap},
 {id:"projects",label:"Projeler",description:"Talimatları ve referans notlarını düzenle.",icon:FolderOpen},
 {id:"research",label:"Araştırma",description:"Kaynakları bul, karşılaştır ve özetle.",icon:Search},
 {id:"chart",label:"İnteraktif",description:"Etkileşimli grafikler oluştur.",icon:ChartNoAxesColumn},
 {id:"code",label:"Code Lab",description:"Sayısal kod yaz ve güvenli ortamda çalıştır.",icon:Code2},
 {id:"files",label:"Artifacts",description:"Metinlerden belgeler ve dosyalar oluştur.",icon:FileText},
 {id:"compare",label:"Multi-AI",description:"İki ayrı modelin yanıtını karşılaştır.",icon:Layers},
 {id:"agent",label:"Agent Mode",description:"Onaylı adımlarla yazı taslağı oluştur.",icon:Brain},
 {id:"workflow",label:"Workflows",description:"Çok aşamalı metin iş akışları oluştur.",icon:Workflow},
] as const;
export type WorkspaceTool=typeof workspaceTools[number]["id"];
export function workspaceToolFromHash(hash:string):WorkspaceTool{
 const id=hash.replace(/^#/,"");
 return workspaceTools.find(tool=>tool.id===id)?.id??"projects";
}
export const workspaceToolHref=(id:WorkspaceTool)=>"/workspace#"+id;
