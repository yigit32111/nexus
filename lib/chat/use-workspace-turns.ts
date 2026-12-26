"use client";
import {useRef,useState,type Dispatch,type RefObject,type SetStateAction} from "react";
import type {WorkspaceArea} from "../workspace/student-workspace";
import {useTurnRecovery,type ServerTurn} from "./use-turn-recovery";
import type {WorkspaceSession} from "./use-workspace-session";

type Options={
  session:WorkspaceSession;
  areaSelection:RefObject<Record<WorkspaceArea,string>>;
  setArea:(area:WorkspaceArea)=>void;
  abortRef:RefObject<AbortController|null>;
  setBusy:(value:boolean)=>void;
  setStreamingMessageId:(value:string|null)=>void;
  setNotice:Dispatch<SetStateAction<string>>;
};

// Recovery owns a read-only status subscription. A local stream can be
// aborted immediately. A durable turn must be stopped by its server owner.
export function useWorkspaceTurns({
  session,areaSelection,setArea,abortRef,setBusy,setStreamingMessageId,setNotice,
}:Options){
  const {loading,userId,history,canvasAccountRef}=session;
  const {chats,setActiveId,adoptServerChat}=history;
  const serverTurnRef=useRef<ServerTurn|null>(null);
  const [reconnect,setReconnect]=useState(false);
  const [recoveryAttempt,setRecoveryAttempt]=useState(0);
  const [turnReady,setTurnReady]=useState(false);
  const cancelServerTurn=useTurnRecovery({loading,userId,chats,recoveryAttempt,canvasAccountRef,abortRef,serverTurnRef,
    areaSelection,setArea,setActiveId,setBusy,setStreamingMessageId,setTurnReady,setReconnect,
    setNotice,adoptServerChat});

  function stopGeneration() {
    if(serverTurnRef.current){void cancelServerTurn(serverTurnRef.current);return;}
    if (abortRef.current) {
      abortRef.current.abort();
    } else {
      setBusy(false);
      setStreamingMessageId(null);
    }
  }

  function retryConnection(){
    if(abortRef.current)return;
    setNotice("");
    setReconnect(false);
    setRecoveryAttempt(n=>n+1);
  }

  return {serverTurnRef,abortRef,turnReady,setTurnReady,setBusy,setStreamingMessageId,
    cancelServerTurn,stopGeneration,reconnect,setReconnect,retryConnection};
}
export type WorkspaceTurns=ReturnType<typeof useWorkspaceTurns>;
