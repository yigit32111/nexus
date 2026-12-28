import {useCallback} from "react";
import type {CanvasDoc} from "../../types/nexus";
import type {WorkspaceSession} from "./use-workspace-session";
import {uid} from "../nexus-utils";
import {initializeCanvasVersions,canvasHasUnsavedChanges} from "../workspace/canvas-versions";
import {writeCanvasDraft} from "../workspace/canvas-draft";

export function useWorkspaceCanvas(session:WorkspaceSession,setNotice:(message:string)=>void){
  const {userId,canvasAccountRef,canvasDoc,setCanvasDoc,setCanvasSaveFailed}=session;
  const changeCanvas=useCallback((doc:CanvasDoc|null)=>{
    if(!userId||canvasAccountRef.current!==userId)return false;
    setCanvasDoc(doc);
    let saved=false;
    try{saved=writeCanvasDraft(window.sessionStorage,userId,doc);}catch{/* storage unavailable */}
    if(!saved)setNotice("Canvas sekme kaydı güncellenemedi. Son düzenlemeleri kaybetmemek için dosyayı indir.");
    setCanvasSaveFailed(Boolean(doc&&!saved));
    return saved;
  },[userId,canvasAccountRef,setCanvasDoc,setCanvasSaveFailed,setNotice]);
  const confirmCanvasReplacement=useCallback(()=>!canvasDoc||(!canvasHasUnsavedChanges(canvasDoc)&&(canvasDoc.versions?.length??0)<=1)||window.confirm("Canvas düzenlemeleri ve oturum içi sürümleri kapanacak. Devam edilsin mi?"),[canvasDoc]);
  const openMessageCanvas=useCallback((doc:CanvasDoc)=>{if(confirmCanvasReplacement())changeCanvas(initializeCanvasVersions(doc,uid()));},[confirmCanvasReplacement,changeCanvas]);

  return {changeCanvas,confirmCanvasReplacement,openMessageCanvas};
}
