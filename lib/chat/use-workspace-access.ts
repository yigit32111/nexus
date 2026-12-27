"use client";
import {useState,useMemo,useEffect,useCallback} from "react";
import type {WorkspaceSession} from "./use-workspace-session";
import type {WorkspaceArea} from "../workspace/student-workspace";
import {workAllowed} from "../core/work-access";
import {canSelectPaidModel} from "../core/usage-balance";
import {conversationArea,chooseAreaChat} from "./conversation-area";
import {newChat} from "../nexus-utils";

export function useWorkspaceAccess(session:WorkspaceSession,legacyWork:boolean,reset:()=>void){
 const {loading,userId,planStatus,credits,refreshModels,prefs,models}=session;
 const [requestedArea,setArea]=useState<WorkspaceArea>(legacyWork?"work":"chat");
 useEffect(()=>{if(new URLSearchParams(window.location.search).get("mode")==="work")setArea("work")},[]);
  const [workPrompt,setWorkPrompt]=useState("");
  const workEnabled=workAllowed(userId,planStatus);
  const area:WorkspaceArea=workEnabled?requestedArea:"chat";
  useEffect(()=>{
    if(loading||!userId||workEnabled||requestedArea!=="work")return;
    setArea("chat");
    setWorkPrompt(userId);
    reset();
    window.history.replaceState(window.history.state,"","/");
  },[loading,userId,workEnabled,requestedArea,reset]);

  const desiredModelId = prefs.model;
  const [extraAccount,setExtraAccount]=useState("");
  const [usageAccount,setUsageAccount]=useState("");
  const openUsage=useCallback(()=>{
    if(userId){setUsageAccount(userId);void refreshModels();}
  },[userId,refreshModels]);
  useEffect(()=>{
    if(!planStatus?.hasExtraCredits||planStatus.accountId!==userId)setExtraAccount("");
  },[planStatus,userId]);
  const paidAccess=canSelectPaidModel(userId,planStatus,credits);
  const effectiveModelId = models.some(m=>m.id===desiredModelId&&m.available!==false&&(m.free===true || paidAccess)) ? desiredModelId : "auto";
  const selectedModel = models.find((m) => m.id === effectiveModelId);
  const canUseExtra = Boolean(userId && planStatus?.accountId===userId && planStatus.hasExtraCredits && selectedModel && !selectedModel.free);


 return {area,setArea,workPrompt,setWorkPrompt,workEnabled,extraAccount,setExtraAccount,
  usageAccount,setUsageAccount,openUsage,paidAccess,effectiveModelId,selectedModel,canUseExtra};
}

export function useAreaChat(session:WorkspaceSession,area:WorkspaceArea,areaSelection:{current:Record<WorkspaceArea,string>}){
 const {loading,userId,history}=session;
 const {chats,setChats,activeId,setActiveId,markDirty}=history;
  const activeChat = useMemo(()=>chats.find(c=>c.id===activeId&&conversationArea(c)===area)||null,[chats,activeId,area]);
  useEffect(()=>{
    if(loading||!userId)return;
    if(activeChat){areaSelection.current[area]=activeChat.id;return;}
    const chosen=chooseAreaChat(chats,area,areaSelection.current[area]);
    if(chosen){setActiveId(chosen.id);return;}
    const fresh=newChat(undefined,area);markDirty(fresh.id);setChats(prev=>[fresh,...prev]);setActiveId(fresh.id);
  },[loading,userId,area,activeChat,chats,markDirty,setChats,setActiveId,areaSelection]);

 return activeChat;
}
