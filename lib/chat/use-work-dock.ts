import {useState,useRef,useEffect,useMemo,type MouseEvent} from "react";
import {workspaceTools} from "../../components/WorkspaceToolCatalog";
import {useInterfaceLanguage} from "../../components/InterfaceLanguage";
import {workFollowUp,type WorkFollowUp} from "../workspace/work-delivery";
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
  setNotice:(s:string)=>void;setMobileMenu:(open:boolean)=>void;
};
export function useWorkDock({legacyWork,area,session,activeChat,attachments,busy,changeArea,setNotice,setMobileMenu}:Options){
  const {t,language}=useInterfaceLanguage();
  const {userId,loading,history:{activeId,composer:{consume,editingMessageId},updateChat}}=session;
  const {files,attachmentReadRef}=attachments;
  const [dock,setDock]=useState<{plan:WorkPlan;chat:string;account:string;key:string;source?:WorkFollowUp;pdf?:WorkspaceAttachments["files"][number]}|null>(null);
  const [mini,setMini]=useState(false);
  const [incoming,setIncoming]=useState<WorkPlan|null>(null);
  const currentDock=dock&&dock.account===userId&&dock.chat===activeId&&area==="work"?dock:null;
  const taskBusy=useRef(false);
  const followUp=useMemo(()=>area==="work"&&!busy?workFollowUp(activeChat,language==="en"):null,
    [activeChat,area,busy,language]);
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
  function openWork(plan:WorkPlan,source?:WorkFollowUp){
    if(area!=="work"||busy||!userId||!activeChat||activeChat.id!==activeId||attachmentReadRef.current||editingMessageId)return;
    if(source){
      if(source.messageId!==activeChat.messages.at(-1)?.id)return;
      if(currentDock?.source?.messageId===source.messageId){setMini(false);return}
    }
    if(taskBusy.current){setMini(false);return}
    if(currentDock?.plan.manual&&plan.manual){
      setDock({...currentDock,plan});setMini(false);setMobileMenu(false);
      if(plan.request)consume();
      return;
    }
    if(currentDock&&!window.confirm(t("Açık çalışmanın kaydedilmemiş düzenlemeleri kapanacak. Devam edilsin mi?")))return;
    setDock({plan,source,chat:activeId,account:userId,key:uid(),pdf:plan.tool==="pdf-reader"?files[0]:undefined});
    setMini(false);setNotice("");setMobileMenu(false);
    if(!source&&(!plan.manual||plan.request)){
      consume();
      if(files.length){
        attachments.setFiles([]);
        session.history.composer.setNeedsFiles(false);
      }
    }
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
  return {followUp,allowSubmit,taskBusy,currentDock,openWork,mini,setMini,saveResult,navigate};
}
