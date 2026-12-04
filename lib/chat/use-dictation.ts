"use client";
import {useCallback,useEffect,useRef,useState,type RefObject} from "react";
import {speechError,speechText} from "../core/speech";
type SpeechResults=Parameters<typeof speechText>[0];
type Recognition={
 lang:string;interimResults:boolean;
 onstart:(()=>void)|null;onend:(()=>void)|null;
 onresult:((event:{results:SpeechResults})=>void)|null;
 onerror:((event:{error:string})=>void)|null;
 start:()=>void;stop:()=>void;abort:()=>void;
};
type SpeechWindow=Window&{SpeechRecognition?:new()=>Recognition;webkitSpeechRecognition?:new()=>Recognition};
type DictationOptions={input:string;onInput:(value:string)=>void;onNotice:(value:string)=>void;textareaRef:RefObject<HTMLTextAreaElement|null>};
function detach(rec:Recognition){rec.onstart=rec.onend=null;rec.onresult=rec.onerror=null;}
export function useDictation({input,onInput,onNotice,textareaRef}:DictationOptions){
 const [isRecording,setIsRecording]=useState(false);
 const recognitionRef=useRef<Recognition|null>(null);
 const dispose=useCallback(()=>{
  const rec=recognitionRef.current;
  recognitionRef.current=null;
  if(rec){detach(rec);try{rec.abort();}catch{/* already stopped */}}
 },[]);
 const cancelDictation=useCallback(()=>{dispose();setIsRecording(false);},[dispose]);
 useEffect(()=>dispose,[dispose]);
 function toggleDictate(){
  const current=recognitionRef.current;
  if(current){try{current.stop();}catch{cancelDictation();}return;}
  const w=window as SpeechWindow;
  const Speech=w.SpeechRecognition||w.webkitSpeechRecognition;
  if(!Speech){
   textareaRef.current?.focus();
   onNotice("Bu tarayıcıda klavyenin mikrofon tuşunu kullanarak yazdırabilirsin.");
   return;
  }
  try{
   const rec=new Speech();
   const prefix=input.trimEnd();
   rec.lang="tr-TR";rec.interimResults=true;
   recognitionRef.current=rec;
   const active=()=>recognitionRef.current===rec;
   onNotice("");
   rec.onstart=()=>{if(active())setIsRecording(true);};
   rec.onresult=event=>{if(active())onInput([prefix,speechText(event.results)].filter(Boolean).join(" "));};
   rec.onerror=event=>{if(active()){cancelDictation();onNotice(speechError(event.error));}};
   rec.onend=()=>{if(active()){recognitionRef.current=null;detach(rec);setIsRecording(false);}};
   rec.start();
  }catch(error){
   cancelDictation();
   onNotice(speechError(error instanceof Error?error.name:""));
  }
 }
 return {isRecording,toggleDictate,cancelDictation};
}
