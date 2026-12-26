"use client";
import {useEffect,useEffectEvent,type Dispatch,type RefObject,type SetStateAction} from "react";
import type {Chat} from "../../types/nexus";
import type {WorkspaceArea} from "../workspace/student-workspace";
import type {CloudChat} from "./cloud-history";
import {syncWorkspaceArea,conversationArea} from "./conversation-area";
import {CHAT_ACCOUNT_HEADER} from "./turn-ownership";
import {readTurnStatus} from "./recovery";
import {decodeTurnSnapshot,fetchTurn,followChatTurn,pauseTurnPoll,turnMessage} from "./resumable-turn";

export type ServerTurn={
  id:string;account:string;chatId:string;accepted:boolean;stopRequested:boolean;cancelling:boolean;
};
type Options={
  loading:boolean;
  userId:string;
  chats:Chat[];
  recoveryAttempt:number;
  canvasAccountRef:RefObject<string>;
  abortRef:RefObject<AbortController|null>;
  serverTurnRef:RefObject<ServerTurn|null>;
  areaSelection:RefObject<Record<WorkspaceArea,string>>;
  setArea:(area:WorkspaceArea)=>void;
  setActiveId:(id:string)=>void;
  setBusy:(value:boolean)=>void;
  setStreamingMessageId:(id:string|null)=>void;
  setTurnReady:(value:boolean)=>void;
  setReconnect:(value:boolean)=>void;
  setNotice:Dispatch<SetStateAction<string>>;
  adoptServerChat:(row:CloudChat,id:string,account:string)=>void;
};

export function useTurnRecovery({loading,userId,chats,recoveryAttempt,canvasAccountRef,abortRef,
  serverTurnRef,areaSelection,setArea,setActiveId,setBusy,setStreamingMessageId,setTurnReady,
  setReconnect,setNotice,adoptServerChat}:Options){
  const latestChats=useEffectEvent(()=>chats);
  // Recover only the existing server turn. A reload never submits another model request.
  useEffect(()=>{
    setReconnect(false);
    setTurnReady(false);
    if(loading||!userId)return;
    const controller=new AbortController();
    let ownsTurn=false;
    async function recover(){
      const snapshot=await readTurnStatus(controller.signal,
        signal=>fetchTurn(userId,signal),pauseTurnPoll,
        ()=>setNotice("Sunucu yanıt durumu kontrol ediliyor. Mevcut istek tekrar gönderilmiyor."));
      if(controller.signal.aborted||canvasAccountRef.current!==userId)return;
      setNotice(previous=>previous.startsWith("Sunucu yanıt durumu kontrol ediliyor.")?"":previous);
      if(!snapshot||!snapshot.job){if(latestChats().some(c=>c.messages.some(m=>m.pendingTurn)))setNotice("Önceki isteğin sunucu kaydı bulunamadı. Otomatik olarak yeniden gönderilmedi.");setTurnReady(true);return;}
      const initial=snapshot,job=snapshot.job;
      if(job.status!=="running"){
        if(initial.chat){
          const local=latestChats().find(c=>c.id===job.chat_id);
          if(local?.messages.some(m=>m.id===job.id&&m.pendingTurn===true))adoptServerChat(initial.chat,job.id,userId);
        }
        setTurnReady(true);return;
      }
      if(abortRef.current)return;
      ownsTurn=true;
      const turn={id:job.id,account:userId,chatId:job.chat_id,accepted:true,stopRequested:false,cancelling:false};
      serverTurnRef.current=turn;abortRef.current=controller;setBusy(true);setStreamingMessageId(job.id);setTurnReady(true);
      if(initial.chat){
        adoptServerChat(initial.chat,job.id,userId);
        const next=conversationArea({messages:Array.isArray(initial.chat.messages)?initial.chat.messages:[],projectId:initial.chat.project_id??undefined});
        areaSelection.current[next]=job.chat_id;setArea(next);setActiveId(job.chat_id);
        syncWorkspaceArea(next);
      }
      setNotice("Devam eden yanıt yeniden bağlandı.");
      try{
        const final=await followChatTurn({account:userId,id:job.id,signal:controller.signal,initial,observe:s=>{if(s.chat)adoptServerChat(s.chat,job.id,userId);},onConnectionLost:()=>setNotice("Bağlantı kesildi; sunucu yanıtı tekrar kontrol ediliyor.")});
        if(!controller.signal.aborted&&canvasAccountRef.current===userId){setNotice(turnMessage(final)?.turnNotice|| (final.job?.status==="completed"?"Yanıt geri yüklendi.":final.job?.status==="cancelled"?"Yanıt durduruldu.":"Sunucuda kaydedilen yanıt geri yüklendi."));}
      }catch(e){if(!controller.signal.aborted){setTurnReady(false);setReconnect(true);setNotice(e instanceof Error?e.message:"Yanıt durumuna ulaşılamadı.");}}
      finally{if(abortRef.current===controller){abortRef.current=null;serverTurnRef.current=null;setBusy(false);setStreamingMessageId(null);}}
    }
    void recover().catch(()=>{if(!controller.signal.aborted){setReconnect(true);setNotice("Yanıt durumuna ulaşılamadı.");}});
    return()=>{controller.abort();if(ownsTurn&&abortRef.current===controller){abortRef.current=null;serverTurnRef.current=null;}};
    // Recovery is scoped to account initialization, never to individual chat renders.
  },[loading,userId,adoptServerChat,setActiveId,recoveryAttempt,abortRef,areaSelection,
    canvasAccountRef,serverTurnRef,setArea,setBusy,setNotice,setReconnect,setStreamingMessageId,setTurnReady]);


  async function cancelServerTurn(turn:ServerTurn){
    turn.stopRequested=true;if(!turn.accepted||turn.cancelling)return;
    turn.cancelling=true;
    try{
      const r=await fetch("/api/chat/turns",{method:"POST",headers:{"Content-Type":"application/json",[CHAT_ACCOUNT_HEADER]:turn.account},body:JSON.stringify({action:"cancel",id:turn.id}),signal:AbortSignal.timeout(12000)});
      if(canvasAccountRef.current!==turn.account)return;
      if(!r.ok)throw Error();
      const snapshot=decodeTurnSnapshot(await r.json(),turn.account);
      if(canvasAccountRef.current!==turn.account||serverTurnRef.current!==turn)return;
      if(snapshot.job?.id!==turn.id||snapshot.job.status==="running")throw Error();
      if(snapshot.chat)adoptServerChat(snapshot.chat,turn.id,turn.account);
      setNotice(snapshot.job.status==="cancelled"?"Yanıt durduruldu.":"Yanıt zaten tamamlandı.");
    }catch{if(canvasAccountRef.current===turn.account&&serverTurnRef.current===turn)setNotice("Durdurma doğrulanamadı. Yanıt durumu yeniden kontrol ediliyor.");}
    finally{turn.cancelling=false;}
  }

  return cancelServerTurn;
}
