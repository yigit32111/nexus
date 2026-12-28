"use client";
import {useCallback,type RefObject,type Dispatch,type SetStateAction} from "react";
import type {Chat,Message,UploadAttachment} from "../../types/nexus";
import type {WorkspaceArea} from "../workspace/student-workspace";
import type {HistoryRow} from "./history-search";
import type {WorkspaceSession} from "./use-workspace-session";
import type {useWorkspaceView} from "./use-workspace-view";
import type {WorkspaceTurns} from "./use-workspace-turns";
import {useWorkDraftHandoff} from "./use-composer-drafts";
import {newChat,uid} from "../nexus-utils";
import {titleFrom} from "./chat-title";
import {deletionTargets,syncWorkspaceArea,conversationArea,chooseAreaChat,persistConversationArea} from "./conversation-area";

export type WorkspaceAttachments={
  files:UploadAttachment[];
  setFiles:Dispatch<SetStateAction<UploadAttachment[]>>;
  attachmentEpochRef:RefObject<number>;
  attachmentTargetRef:RefObject<{account:string;chat:string}>;
  attachmentReadRef:RefObject<boolean>;
};
type Options={
  session:WorkspaceSession;
  view:ReturnType<typeof useWorkspaceView>;
  turns:WorkspaceTurns;
  activeChat:Chat|null;
  visibleChats:HistoryRow[];
  area:WorkspaceArea;
  setArea:(area:WorkspaceArea)=>void;
  areaSelection:RefObject<Record<WorkspaceArea,string>>;
  forwardWorkDraft:RefObject<{id:string;text:string}|null>;
  busy:boolean;
  streamingMessageId:string|null;
  attachments:WorkspaceAttachments;
  setNotice:(value:string)=>void;
  setRecovery:(value:null)=>void;
  projectFilter:string;
  setProjectFilter:(id:string)=>void;
  releasePreviews:(id?:string)=>void;
};

export function useWorkspaceChats({
  session,view,turns,activeChat,visibleChats,area,setArea,areaSelection,forwardWorkDraft,busy,
  streamingMessageId,attachments,setNotice,setRecovery,projectFilter,setProjectFilter,releasePreviews,
}:Options){
  const {history,userId,loading,canvasAccountRef}=session;
  const {setArchiveView,setSearch,setMobileMenu,setSearchTarget,setFindOpen,setLiveVoiceOpen,setIsDragging}=view;
  const {serverTurnRef,abortRef}=turns;
  const {files,setFiles,attachmentReadRef,attachmentTargetRef,attachmentEpochRef}=attachments;
  const {chats,setChats,activeId,setActiveId,markDirty,updateChat,deleteChat,composer,
    removedIds}=history;
  const {editingMessageId,input,setText}=composer;
  const {cancelDictation}=session.dictation;

  const switchAttachments=useCallback((id:string)=>{
    attachmentEpochRef.current++;
    attachmentTargetRef.current={account:canvasAccountRef.current,chat:id};
    setFiles([]);
  },[attachmentEpochRef,attachmentTargetRef,canvasAccountRef,setFiles]);

  const createChat = useCallback(
    (gemId?: string) => {
      const c = newChat(gemId,area);
      markDirty(c.id);
      setChats((prev) => [c, ...prev]);
      switchAttachments(c.id);
      setActiveId(c.id);
      setArchiveView(false);
      setSearch("");
      if (window.innerWidth <= 820) {
        setMobileMenu(false);
      }
      return c;
    },
    [markDirty,area,setActiveId,setChats,switchAttachments,setArchiveView,setSearch,setMobileMenu]
  );

  useWorkDraftHandoff(userId,!loading&&area==="work"?activeChat?.id:undefined,
    !!composer.entries?.has(activeId),createChat,setText);

  function changeArea(next:WorkspaceArea){
    if(next===area||busy||abortRef.current||attachmentReadRef.current)return;
    if(files.length){setNotice("Dosyalar Çalışma moduna ait. Önce dosyaları kaldır veya isteğini tamamla.");return;}
    if(editingMessageId){setNotice("Mod değiştirmeden önce mesaj düzenlemesini tamamla veya iptal et.");return;}
    areaSelection.current[area]=activeChat?.id??"";
    const pending=forwardWorkDraft.current;
    forwardWorkDraft.current=null;
    setArchiveView(false);setSearch("");setRecovery(null);
    const target=chooseAreaChat(chats,next,areaSelection.current[next])??newChat(undefined,next);
    if(!chats.includes(target)){markDirty(target.id);setChats(prev=>[target,...prev]);}
    if(next==="work"&&pending?.id===activeId&&pending.text===input)composer.transfer(target.id,input);
    setActiveId(target.id);
    attachmentEpochRef.current++;
    cancelDictation();setLiveVoiceOpen(false);setArea(next);setIsDragging(false);setNotice("");
    if(next==="chat"){setProjectFilter("");}
    syncWorkspaceArea(next);
  }

  function onSelectChat(id:string,messageId?:string){
    if(!chats.some(c=>c.id===id&&conversationArea(c)===area))return;
    setFindOpen(false);
    setSearchTarget(messageId ? {chatId:id,messageId} : undefined);
    if(id!==activeId)switchAttachments(id);
    setActiveId(id);
    if (window.innerWidth <= 820) setMobileMenu(false);
  }

  function onMoveChat(chat:Chat){
    if(busy||abortRef.current||attachmentReadRef.current||files.length||editingMessageId)return;
    const next=conversationArea(chat)==="chat"?"work":"chat";
    if(!window.confirm(next==="work"?"Bu konuşmanın tamamı Çalışma geçmişine taşınsın mı?":"Bu konuşmanın tamamı Sohbet geçmişine taşınsın mı?"))return;
    updateChat(chat.id,c=>({...c,area:next,messages:persistConversationArea(c.messages,next),projectId:next==="chat"?undefined:c.projectId,updatedAt:Date.now()}));
    if(activeId===chat.id){setRecovery(null);setActiveId("");}
  }

  function onRenameChat(chat:Chat){
    if(serverTurnRef.current?.chatId===chat.id)return;
    const name = window.prompt("Sohbet adını yaz:", chat.title);
    if (name?.trim()) updateChat(chat.id, (c) => ({ ...c, title: name.trim().slice(0, 100) }));
  }

  function onToggleChatFlag(id:string,key:"pinned"|"archived"){
    if(serverTurnRef.current?.chatId===id)return;
    updateChat(id, (c) => ({ ...c, [key]: !c[key], updatedAt: Date.now() }));
  }

  function onDeleteChat(id:string){
    const chat=chats.find(c=>c.id===id);
    if(!chat||removedIds.current.has(id))return;
    if(serverTurnRef.current?.chatId===id||chat.messages.some(m=>m.id===streamingMessageId)){setNotice("Önce devam eden yanıtı durdur.");return;}
    if (!window.confirm("Bu sohbet silinsin mi?")) return;
    deleteChat(chat,()=>releasePreviews(id));
    if(activeId!==id)return;
    switchAttachments("");
    const visible = visibleChats.find(({chat}) => !removedIds.current.has(chat.id))?.chat;
    if(visible){setActiveId(visible.id);return;}
    setArchiveView(false);
    setSearch("");
    const next=chooseAreaChat(chats.filter(c=>!removedIds.current.has(c.id)&&(!projectFilter||c.projectId===projectFilter)),area);
    if(next){setActiveId(next.id);return;}
    const fresh = newChat(undefined,area);
    fresh.projectId = projectFilter || undefined;
    setChats(current=>[fresh,...current]);
    setActiveId(fresh.id);
  }

  function onForkMessage(message:Message){
    if(!activeChat || busy)return;
    const index=activeChat.messages.findIndex(m=>m.id===message.id);
    if(index<0)return;
    const fork:Chat={...newChat(activeChat.gemId,area),title:titleFrom("Dal: "+activeChat.title),projectId:activeChat.projectId,messages:activeChat.messages.slice(0,index+1).map(m=>({...m,id:uid()})),updatedAt:Date.now()};
    switchAttachments(fork.id);
    markDirty(fork.id);
    setChats(prev=>[fork,...prev]);
    setActiveId(fork.id);
    setArchiveView(false);
    setNotice("Sohbetin bağımsız bir dalı oluşturuldu.");
  }

  function onClearAllChats(scope:"chat"|"work"|"all",english:boolean){
    if(!userId||canvasAccountRef.current!==userId||loading)return;
    if(busy||serverTurnRef.current||abortRef.current||attachmentReadRef.current){
      window.alert(english?"Finish the current operation first.":"Önce devam eden işlemi bitir.");return;
    }
    const targets=deletionTargets(chats,scope,removedIds.current);
    if(!targets.length){window.alert(english?"No loaded conversations in this selection.":"Bu seçimde yüklü konuşma yok.");return;}
    const label=english?{chat:"Chat",work:"Work",all:"Chat + Work"}[scope]:{chat:"Sohbet",work:"Çalışma",all:"Sohbet + Çalışma"}[scope];
    if(!window.confirm(english
      ?label+" · Permanently delete "+targets.length+" loaded conversations, including archived ones? This cannot be undone."
      :label+" · Arşivdekiler dahil yüklü "+targets.length+" konuşma kalıcı olarak silinsin mi? Bu işlem geri alınamaz."))return;
    for(const chat of targets)deleteChat(chat,()=>releasePreviews(chat.id));
    if(scope==="all"||scope==="work")areaSelection.current.work="";
    if(scope==="all"||scope==="chat")areaSelection.current.chat="";
    if(targets.some(chat=>chat.id===activeId)){
      forwardWorkDraft.current=null;
      cancelDictation();setProjectFilter("");createChat();
    }
  }

  return {createChat,changeArea,onForkMessage,onClearAllChats,
    chatActions:{onSelectChat,onMoveChat,onToggleChatFlag,onRenameChat,onDeleteChat}};
}
