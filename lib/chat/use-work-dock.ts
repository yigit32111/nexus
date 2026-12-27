import {useState,useRef,useEffect,type MouseEvent} from "react";
import {workspaceTools} from "../../components/WorkspaceToolCatalog";
import {useInterfaceLanguage} from "../../components/InterfaceLanguage";
import {uid} from "../nexus-utils";
import type {WorkPlan} from "../workspace/work-plan";
import type {WebSource} from "../core/web-source";
import type {Chat} from "../../types/nexus";
import type {WorkspaceSession} from "./use-workspace-session";
import type {WorkspaceAttachments} from "./use-workspace-chats";
type Area="work"|"chat";
type Options={
  legacyWork:boolean;area:Area;session:WorkspaceSession;activeChat:Chat|null;
  attachments:WorkspaceAttachments;busy:boolean;changeArea:(area:Area)=>void;
  setNotice:(s:string)=>void;setMobileMenu:(open:boolean)=>void;send:()=>Promise<string>;
};
export function useWorkDock({legacyWork,area,session,activeChat,attachments,busy,changeArea,setNotice,setMobileMenu,send}:Options){
  const {t}=useInterfaceLanguage();
  const {userId,loading,history:{activeId,composer:{input,setInput,editingMessageId},updateChat}}=session;
  const {files,attachmentReadRef}=attachments;
  const [dock,setDock]=useState<{plan:WorkPlan;chat:string;account:string;key:string;pdf?:WorkspaceAttachments["files"][number]}|null>(null);
  const [mini,setMini]=useState(false);
  const [incoming,setIncoming]=useState<WorkPlan|null>(null);
  const currentDock=dock&&dock.account===userId&&dock.chat===activeId&&area==="work"?dock:null;
  const taskBusy=useRef(false);
  const routing=useRef<AbortController|null>(null);
  const [routingNow,setRoutingNow]=useState(false);
  useEffect(()=>()=>{routing.current?.abort();routing.current=null},[activeId,userId,input,area,files,busy]);
  useEffect(()=>{if(!routing.current)setRoutingNow(false)},[activeId,userId,input,area,files,busy]);
  useEffect(()=>{
    if(legacyWork){
      const tool=workspaceTools.find(item=>"#"+item.id===location.hash)?.id;
      if(tool)setIncoming({tool,manual:true,request:""});
      historyReplace();
    }
    function historyReplace(){window.history.replaceState(window.history.state,"","/?mode=work")}
  },[legacyWork]);
  useEffect(()=>{
    if(incoming&&area==="work"&&activeChat&&userId&&!loading){
      setDock({plan:incoming,chat:activeChat.id,account:userId,key:uid()});setMini(false);setIncoming(null);
    }
  },[incoming,area,activeChat,userId,loading]);
  function openWork(plan:WorkPlan){
    if(area!=="work")return;
    if(taskBusy.current){setMini(false);return}
    if(currentDock?.plan.manual&&plan.manual){
      setDock({...currentDock,plan});setMini(false);setMobileMenu(false);
      if(plan.request)setInput("");
      return;
    }
    if(currentDock&&!window.confirm(t("Açık çalışmanın kaydedilmemiş düzenlemeleri kapanacak. Devam edilsin mi?")))return;
    setDock({plan,chat:activeId,account:userId,key:uid(),pdf:plan.tool==="pdf-reader"?files[0]:undefined});
    setMini(false);setNotice("");setMobileMenu(false);
    if(!plan.manual||plan.request){
      setInput("");
      if(files.length){
        attachments.setFiles([]);
        session.history.composer.setNeedsFiles(false);
      }
    }
  }
  function suggestWork(){
    if(routing.current)return;
    const controller=new AbortController();
    routing.current=controller;setRoutingNow(true);
    void import("../workspace/work-run").then(m=>m.suggest(userId,input,controller.signal)).catch(()=>null).then(plan=>{
      if(controller.signal.aborted)return;
      routing.current=null;setRoutingNow(false);
      if(plan)openWork(plan);else void send();
    });
  }
  function saveResult(text:string,webSources?:WebSource[],search?:string){
    if(!currentDock)return;
    const now=Date.now(),question=search||currentDock.plan.request;
    const askId=uid(),replyId=uid();
    updateChat(currentDock.chat,c=>({...c,updatedAt:now,title:c.messages.some(m=>m.role==="user")?c.title:question.slice(0,70),
      messages:[...c.messages.filter(m=>m.id!=="intro"),
       {id:askId,role:"user",workspaceArea:"work",content:question,createdAt:now},
       {id:replyId,role:"assistant",workspaceArea:"work",content:text.slice(0,79000),...(webSources?.length?{webSources}:{}),createdAt:now+1}]}));
  }
  function navigate(event:MouseEvent){
        if(!(event.target instanceof Element)||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||event.button!==0)return;
        const link=(event.target as Element).closest<HTMLAnchorElement>('a[href^="/workspace"]');
        if(!link||link.pathname!=="/workspace")return;
        event.preventDefault();
        if(busy||editingMessageId||attachmentReadRef.current)return;
        const tool=workspaceTools.find(item=>"#"+item.id===link.hash)?.id;
        setMobileMenu(false);
        if(area==="chat"){changeArea("work");if(tool)setIncoming({tool,manual:true,request:""})}
        else if(tool)openWork({tool,manual:true,request:""});

  }
  function allowSubmit(action:()=>void){
    if(taskBusy.current){setNotice(t("Önce açık çalışmayı tamamla veya durdur."));setMini(false);return}
    action();
  }
  return {allowSubmit,taskBusy,currentDock,openWork,mini,setMini,routingNow,suggestWork,saveResult,navigate};
}
