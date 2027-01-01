export const workspaceTools=[
 {id:"science-simulator",label:"Science Simulator"},
 {id:"math-studio",label:"Math Studio"},
 {id:"student-dashboard",label:"Öğrenci kontrol paneli"},
 {id:"pdf-reader",label:"PDF okuyucu ve not defteri"},
 {id:"planner",label:"Çalışma planlayıcısı"},
 {id:"study",label:"Öğrenme laboratuvarı"},
 {id:"projects",label:"Projeler"},
 {id:"research",label:"Araştırma"},
 {id:"chart",label:"İnteraktif"},
 {id:"code",label:"Code Lab"},
 {id:"files",label:"Artifacts"},
 {id:"compare",label:"Multi-AI"},
 {id:"agent",label:"Agent Mode"},
 {id:"workflow",label:"Workflows"},
] as const;
export type WorkspaceTool=typeof workspaceTools[number]["id"];
export function workspaceToolFromHash(hash:string):WorkspaceTool{
 const id=hash.replace(/^#/,"");
 return workspaceTools.find(tool=>tool.id===id)?.id??"projects";
}
export const workspaceToolHref=(id:WorkspaceTool)=>"/workspace#"+id;
