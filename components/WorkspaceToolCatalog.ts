import {FolderOpen,Search,ChartNoAxesColumn,Code2,FileText,Layers,Brain,Workflow,GraduationCap,CalendarDays,BookOpen,LayoutDashboard,Calculator,FlaskConical} from "lucide-react";

export const workspaceTools=[
 {id:"science-simulator",label:"Science Simulator",description:"Dijital fizik ve biyoloji simülasyonları.",icon:FlaskConical},
 {id:"math-studio",label:"Math Studio",description:"Fonksiyon grafikleri, denklemler ve hesaplama.",icon:Calculator},
 {id:"student-dashboard",label:"Öğrenci kontrol paneli",description:"Kaydedilen çalışmalar ve konu bazlı ilerleme.",icon:LayoutDashboard},
 {id:"pdf-reader",label:"PDF okuyucu ve not defteri",description:"Sayfa sayfa oku, not al ve yapay zekâ ile çalış.",icon:BookOpen},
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
