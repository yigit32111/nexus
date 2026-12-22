"use client";
import {useEffect, useEffectEvent, useRef, useState} from "react";
import {decodeServerTask, type ServerTask} from "./server-task-state";
import {resumeRequest, workPollDelay, workVersion} from "./work-recovery";
import type {TaskCheckpoint} from "./task-checkpoints";

type Draft = Pick<TaskCheckpoint, "topic" | "output" | "steps">;

export function useWorkJob(account:string, hasDraft:boolean, restore:(job:ServerTask)=>void) {
  const [job,setJob]=useState<ServerTask|null>(null);
  const [attachedId,setAttachedId]=useState<string|null>(null);
  const [ready,setReady]=useState(false);
  const [connectionError,setConnectionError]=useState(false);
  const [submitting,setSubmitting]=useState(false);
  const [revision,setRevision]=useState(0);
  const [error,setError]=useState("");
  // undefined follows the initial account snapshot, null protects local edits.
  const selected=useRef<string|null|undefined>(hasDraft ? null : undefined);
  const pendingId=useRef<string|null>(null);
  const request=useRef<AbortController|null>(null);
  const reading=useRef<AbortController|null>(null);
  const latest=useRef<ServerTask|null>(null);

  function open(task:ServerTask) {
    setAttachedId(task.id);
    selected.current=task.id;
    restore(task);
    setError("");
  }

  function accept(current:ServerTask|null) {
    const previous=latest.current;
    setSubmitting(false);
    latest.current=current;
    setJob(current);
    setReady(true);
    setConnectionError(false);
    const submitted=pendingId.current;
    pendingId.current=null;
    if(submitted && current?.id!==submitted) {
      setError("Başlatma doğrulanamadı. Düzenlemelerin korundu.");
      return;
    }
    if(current && previous && workVersion(current)===workVersion(previous))return;
    if(current && (submitted || selected.current===undefined || current.id===selected.current))open(current);
  }

  const onSnapshot=useEffectEvent(accept);
  useEffect(()=>{
    let timer:ReturnType<typeof setTimeout>|undefined;
    let readingNow=false, unchanged=0, failures=0;
    const controller=new AbortController();
    reading.current=controller;
    async function poll(){
      if(request.current || controller.signal.aborted || document.hidden || readingNow)return;
      readingNow=true;
      clearTimeout(timer);
      let again=true;
      try {
        const known=latest.current;
        const headers=new Headers({"X-Nexus-Account":account});
        if(known?.status==="running")headers.set("X-Nexus-Work-Version",workVersion(known));
        const response=await fetch("/api/work/jobs",{cache:"no-store",headers,
          signal:AbortSignal.any([controller.signal,AbortSignal.timeout(10000)])});
        if(!response.ok)throw Error("jobs");
        const body=await response.json();
        if(controller.signal.aborted)return;
        if(body.unchanged===true && known?.status==="running" && !pendingId.current){
          unchanged++;
          setReady(true);
          setConnectionError(false);
        }else{
          const current=decodeServerTask(body.job);
          if(body.job!==null && !current)throw Error("invalid");
          onSnapshot(current);
          unchanged=0;
          again=current?.status==="running";
        }
        failures=0;
      }catch{
        if(controller.signal.aborted)return;
        failures++;
        setConnectionError(true);
        setReady(false);
      }finally{
        readingNow=false;
        if(!controller.signal.aborted){
          if(again&&!document.hidden)timer=setTimeout(poll,workPollDelay(unchanged,failures));
        }
      }
    }
    const wake=()=>{if(!document.hidden)void poll();};
    document.addEventListener("visibilitychange",wake);
    window.addEventListener("online",wake);
    if(!revision||pendingId.current||latest.current?.status==="running")void poll();
    return ()=>{
      controller.abort();
      clearTimeout(timer);
      window.removeEventListener("online",wake);
      document.removeEventListener("visibilitychange",wake);
    };
  },[account,revision]);

  useEffect(()=>()=>{request.current?.abort();},[account]);

  async function post(body:object, id:string|null) {
    if(request.current||!ready)return;
    reading.current?.abort();
    const controller=new AbortController();
    request.current=controller;
    pendingId.current=id;
    setSubmitting(true);
    setReady(false);
    setError("");
    try {
      const response=await fetch("/api/work/jobs",{method:"POST",
        headers:{"Content-Type":"application/json","X-Nexus-Account":account},
        signal:AbortSignal.any([controller.signal,AbortSignal.timeout(10000)]),
        body:JSON.stringify(body)});
      const data=await response.json();
      if(controller.signal.aborted)return;
      const current=decodeServerTask(data.job);
      if(!current)throw Error("unknown");
      accept(current);
      if(!response.ok || (id && current.id!==id))setError("Görev değişti. Güncel kaydı kontrol et.");
    }catch{
      if(!controller.signal.aborted)setConnectionError(true);
    }finally{
      request.current=null;
      if(!controller.signal.aborted){
        if(!id)setSubmitting(false);
        // Reconcile a lost response with a read. Never replay a POST.
        setRevision(value=>value+1);
      }
    }
  }

  function start(draft:Draft, mode:ServerTask["mode"], retry:boolean) {
    if(!ready||request.current||job?.status==="running")return;
    const id=crypto.randomUUID();
    const body=job && selected.current===job.id
      ? resumeRequest(job,id,mode,retry)
      : {id,previous:job?.id??null,mode,task:{...draft,id,updatedAt:Date.now()}};
    void post(body,id);
  }

  function cancel(){
    if(job?.status==="running")void post({action:"cancel",id:job.id},null);
  }

  function detach(){
    setAttachedId(null);
    selected.current=null;
    setError("");
  }
  return {job,attached:job?.id===attachedId,ready,connectionError,error,open,detach,start,cancel,
    busy:submitting||job?.status==="running"};
}
