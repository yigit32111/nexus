"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {connectionChange,personalApi} from "./client";
import type {ModelInfo,Prefs} from "../../types/nexus";

export function usePersonalModels(account:string,active:boolean,selected:string,
 setPrefs:(fn:(p:Prefs)=>Prefs)=>void,notice:(text:string)=>void,en:boolean){
 const [snapshot,setSnapshot]=useState<{account:string;models:ModelInfo[]}>();
 const version=useRef(0);
 const restored=useRef("");
 useEffect(()=>{restored.current="";},[account]);
 const selectedRef=useRef(selected);
 useEffect(()=>{selectedRef.current=selected;},[selected]);
 const refresh=useCallback(async()=>{
  const token=++version.current,initial=selectedRef.current;
  if(!account)return;
  try{
   const result=await personalApi<{models:ModelInfo[];defaultModel?:string}>(account,"models");
   if(token!==version.current)return;
   setSnapshot({account,models:result.models});
   const id=selectedRef.current;
   const first=restored.current!==account;
   restored.current=account;
   const saved=result.defaultModel;
   // Never switch a manually selected platform model or an ongoing turn on refresh.
   if(first&&initial==="auto"&&id===initial&&saved&&result.models.some(m=>m.id===saved)){
    setPrefs(p=>p.model===initial?{...p,model:saved}:p);
   }else if(id.startsWith("byok/")&&!result.models.some(m=>m.id===id)){
    setPrefs(p=>p.model===id?{...p,model:"auto"}:p);
    notice(en?"Personal model removed. NEXUS Auto selected.":"Kişisel model kaldırıldı. NEXUS Auto seçildi.");
   }
  }catch{if(token===version.current)setSnapshot(undefined);}
 },[account,setPrefs,notice,en]);
 useEffect(()=>{
  if(!account)return;
  if(active)void refresh();
  const change=(event:Event)=>{if((event as CustomEvent).detail===account)void refresh();};
  window.addEventListener(connectionChange,change);
  const channel=typeof BroadcastChannel==="undefined"?null:new BroadcastChannel(connectionChange);
  if(channel)channel.onmessage=e=>{if(e.data===account)void refresh();};
  return ()=>{version.current++;channel?.close();window.removeEventListener(connectionChange,change);};
 },[active,account,refresh]);
 return {models:snapshot?.account===account?snapshot.models:undefined,refresh};
}
