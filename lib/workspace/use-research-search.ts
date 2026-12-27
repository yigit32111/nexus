"use client";
import {useEffect,useRef,useState} from "react";
import {readSseData} from "../core/sse-data";
import {CHAT_ACCOUNT_HEADER} from "../chat/turn-ownership";
import {safeResearchUrl} from "../core/web-source";
import {useInterfaceLanguage} from "../../components/InterfaceLanguage";

class ResearchError extends Error {}
const stages:Record<string,[string,string]>={
 planning:["Araştırma planlanıyor","Planning research"],
 expanding:["Eksik bilgiler için ek arama yapılıyor","Searching for missing evidence"],
 searching:["Web’de aranıyor","Searching the web"],
 reading:["Kaynaklar okunuyor","Reading sources"],
 comparing:["Kayıtlar karşılaştırılıyor","Comparing records"],
 checking:["Kaynak bağlantıları kontrol ediliyor","Checking source links"],
 preparing:["Sonuçlar hazırlanıyor","Preparing results"],
};
export type ResearchSource={title:string;text:string;url:string;lang:string;host?:string;coverage?:string;publishedAt?:string};
export function useResearchSearch(account:string){
 const {language}=useInterfaceLanguage();
 const en=language==="en";
 const active=useRef<AbortController|null>(null);
 const [progress,setProgress]=useState("");
 useEffect(()=>()=>{active.current?.abort();},[account]);
 async function run(query:string,scope:string,deep=false){
  active.current?.abort();
  const controller=new AbortController();
  active.current=controller;
  const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(deep?45000:24000)]);
  setProgress(en?"Sending request":"İstek gönderiliyor");
  const start=performance.now();
  try{
   const response=await fetch("/api/research",{method:"POST",headers:{"Content-Type":"application/json",Accept:"text/event-stream",[CHAT_ACCOUNT_HEADER]:account},
    body:JSON.stringify({query,scope,locale:language,depth:deep?"deep":"standard"}),signal});
   let result;
   const streaming=response.headers.get("content-type")?.includes("text/event-stream");
   if(streaming&&response.body){
    for await(const frame of readSseData(response.body)){
     const data=JSON.parse(frame);
     if(Object.hasOwn(stages,data.stage))setProgress(stages[data.stage][en?1:0]);
     if(data.result)result=data.result;
    }
   }else result=await response.json();
   signal.throwIfAborted();
   if(!response.ok||!Array.isArray(result?.sources)){
    if(!en&&typeof result?.error==="string")throw new ResearchError(result.error);
    if(response.status===429)throw new ResearchError(en?"Research quota exceeded.":"Araştırma kotası doldu.");
    throw Error("invalid");
   }
   const sources:ResearchSource[]=result.sources.filter((r:ResearchSource)=>safeResearchUrl(r?.url)&&typeof r.title==="string"&&typeof r.text==="string");
   const unavailable=Array.isArray(result.unavailable)&&result.unavailable.length?(en?" Unavailable: ":" Erişilemeyen: ")+result.unavailable.join(", "):"";
   const coverage=en?(result.passes?result.passes+" web search rounds":"Excerpts and metadata only."):String(result.coverage??"");
   return {sources,asOf:typeof result.asOf==="string"?result.asOf:"",coverage:sources.length+(en?" sources":" kaynak")+" · "+Math.round(performance.now()-start)+" ms · "+coverage+unavailable};
  }catch(error){
   if(error instanceof ResearchError)throw error;
   if(signal.reason?.name==="TimeoutError")throw Error(en?"Search timed out. Try a narrower query.":"Arama zaman aşımına uğradı. Daha belirgin bir sorgu dene.");
   throw Error(controller.signal.aborted?(en?"Search stopped":"Arama durduruldu"):(en?"No results or service unavailable":"Sonuç yok veya servise ulaşılamadı."));
  }finally{
   if(active.current===controller){active.current=null;setProgress("");}
  }
 }
 return {run,progress,cancel:()=>active.current?.abort()};
}
