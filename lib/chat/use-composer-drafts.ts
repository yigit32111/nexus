"use client";
import {useCallback,useEffect,useLayoutEffect,useState,type SetStateAction} from "react";
import {changeDraft,composerKey,persistComposers,readComposers,transferDraft,type DraftBook} from "./composer-drafts";
import {decodeWorkHandoff,WORK_REQUEST_KEY} from "../workspace/work-intent";
import type {Message} from "../../types/nexus";

const emptyBook=(account=""):DraftBook=>({account,entries:new Map()});
type Edit={account:string;chat:string;id:string;text:string};

// An edit of an existing message is separate from the unsent next message.
// It stays in memory and is never restored as a fresh request on reload.
export function useComposerDrafts(userId:string,activeId:string){
  const [book,setBook]=useState(emptyBook);
  const [failed,setFailed]=useState(false);
  const [edit,setEdit]=useState<Edit|null>(null);
  const currentEdit=edit?.chat===activeId && edit.account===userId?edit:null;
  const entries=book.account===userId?book.entries:undefined;
  const current=entries?.get(activeId);

  const load=useCallback((account:string)=>{
    let snapshot;
    try{snapshot=readComposers(window.sessionStorage,account)}
    catch{snapshot={entries:new Map(),focused:""}}
    setBook({account,entries:snapshot.entries});
    return snapshot;
  },[]);
  useLayoutEffect(()=>{
    if(!book.account||book.account!==userId)return;
    try{setFailed(!persistComposers(window.sessionStorage,book,activeId))}
    catch{setFailed(true)}
  },[book,userId,activeId]);
  useLayoutEffect(()=>{setEdit(null)},[userId,activeId]);

  const reset=useCallback((account:string)=>{
    try{window.sessionStorage.removeItem(composerKey(account))}catch{/* Memory still clears. */}
    setBook(emptyBook());
    setEdit(null);
    setFailed(false);
  },[]);
  const forget=useCallback((ids:ReadonlySet<string>)=>{
    setBook(old=>{
      if(!Array.from(ids).some(id=>old.entries.has(id)))return old;
      const entries=new Map(old.entries);
      for(const id of ids)entries.delete(id);
      return {...old,entries};
    });
  },[]);
  const setText=useCallback((id:string,value:SetStateAction<string>)=>{
    setBook(old=>changeDraft(old,userId,id,d=>({...d,text:typeof value==="function"?value(d.text):value})));
  },[userId]);
  function setInput(value:SetStateAction<string>){
    if(!currentEdit)return setText(activeId,value);
    setEdit(old=>old && old.chat===activeId && old.id===currentEdit.id
      ?{...old,text:typeof value==="function"?value(old.text):value}:old);
  }
  function setNeedsFiles(needed:boolean){
    setBook(old=>changeDraft(old,userId,activeId,d=>needed?{...d,needsFiles:true}:{text:d.text}));
  }
  function startEdit(message:Message){
    setEdit({account:userId,chat:activeId,id:message.id,text:message.content});
  }
  function consume(){
    if(currentEdit){
      setEdit(null);
      setNeedsFiles(false);
    }else setBook(old=>changeDraft(old,userId,activeId,()=>({text:""})));
  }
  function restoreRejected(text:string){
    if(currentEdit){
      setEdit(old=>old??currentEdit);
    }else setText(activeId,existing=>existing||text);
  }
  const transfer=(target:string,text:string)=>setBook(old=>transferDraft(old,userId,activeId,target,text));
  function clearAll(){setBook(emptyBook(userId));setEdit(null)}
  return {load,reset,forget,clearAll,entries,failed:failed&&!!entries?.size,setNeedsFiles,needsFiles:!!current?.needsFiles,
    input:currentEdit?.text??current?.text??"",setInput,setText,editingMessageId:currentEdit?.id??null,
    startEdit,cancelEdit:()=>setEdit(null),consume,restoreRejected,transfer};
}

// An explicit tool handoff must not overwrite a different unsent Work draft.
export function useWorkDraftHandoff(account:string,chatId:string|undefined,occupied:boolean,
  createChat:()=>{id:string},setText:(id:string,text:string)=>void){
  useEffect(()=>{
    if(!account||!chatId)return;
    try{
      const raw=sessionStorage.getItem(WORK_REQUEST_KEY);
      if(!raw)return;
      const handoff=decodeWorkHandoff(raw,account);
      sessionStorage.removeItem(WORK_REQUEST_KEY);
      if(handoff?.tool==="chat")setText(occupied?createChat().id:chatId,handoff.request);
    }catch{/* Session storage is optional. */}
  },[account,chatId,occupied,createChat,setText]);
}
