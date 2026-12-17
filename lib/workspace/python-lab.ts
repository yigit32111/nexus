import {validatePythonDataFile,validPythonPlot,type PythonDataFile} from "./python-data.ts";
export const PYTHON_MAX_SOURCE=12000;
export const PYTHON_MAX_INPUT=4000;
export const PYTHON_MAX_OUTPUT=8000;
export const PYTHON_PACKAGES=["numpy","pandas","matplotlib","python-calamine"] as const;
export type PythonPackage=typeof PYTHON_PACKAGES[number];
export type PythonLoadingStage="frame"|"worker"|"interpreter"|"packages";
export type PythonResult={ok:boolean;text:string;truncated:boolean;plots:Uint8Array[]}|{ok:false;reason:"limit"|"unavailable"|"stopped"};
export function runPython(source:string,stdin:string,packages:PythonPackage[],signal:AbortSignal,onReady?:()=>void,file?:PythonDataFile,onProgress?:(stage:PythonLoadingStage)=>void):Promise<PythonResult>{
 if(signal.aborted)return Promise.resolve({ok:false,reason:"stopped"});
 if(!source.trim()||source.length>PYTHON_MAX_SOURCE||stdin.length>PYTHON_MAX_INPUT||packages.length>4||packages.some(p=>!PYTHON_PACKAGES.includes(p))||(file!==undefined&&!validatePythonDataFile(file)))return Promise.resolve({ok:false,reason:"limit"});
 return new Promise(resolve=>{
  const id=crypto.randomUUID(),frame=document.createElement("iframe");
  frame.setAttribute("sandbox","allow-scripts");frame.setAttribute("title","Python sandbox");frame.setAttribute("aria-hidden","true");frame.hidden=true;frame.src="/api/python-sandbox";
  let settled=false,ready=false,dispatched=false,timer:ReturnType<typeof setTimeout>;
  let probe:ReturnType<typeof setInterval>|undefined;
  // Opaque sandbox origin cannot be a targetOrigin. This sends only a request ID
  // to this specific iframe window; replies require exact source, null origin and ID.
  // nosemgrep: javascript.browser.security.wildcard-postmessage-configuration.wildcard-postmessage-configuration
  const ping=()=>{if(!settled&&!dispatched)frame.contentWindow?.postMessage({type:"nexus-python-ping",id},"*");};
  const stopProbe=()=>{if(probe!==undefined){clearInterval(probe);probe=undefined;}};
  const stop=()=>finish({ok:false,reason:"stopped"});
  function finish(result:PythonResult){if(settled)return;settled=true;stopProbe();clearTimeout(timer);signal.removeEventListener("abort",stop);window.removeEventListener("message",receive);frame.remove();resolve(result);}
  function receive(event:MessageEvent){
   if(event.source!==frame.contentWindow||event.origin!=="null"||event.data?.id!==id)return;
   const data=event.data;
   // Only after the matching opaque-frame handshake; no cookies or provider keys.
   // nosemgrep: javascript.browser.security.wildcard-postmessage-configuration.wildcard-postmessage-configuration
   if(data.type==="frame-ready"&&!dispatched){dispatched=true;stopProbe();clearTimeout(timer);timer=setTimeout(()=>finish({ok:false,reason:"unavailable"}),90000);frame.contentWindow?.postMessage({type:"nexus-python-run",id,source,stdin,packages:[...new Set(packages)],file},"*");return;}
   if(!dispatched)return;
   if(data.type==="loading"&&!ready){if(data.stage==="worker"||data.stage==="interpreter"||data.stage==="packages")onProgress?.(data.stage);return;}
   if(data.type==="ready"&&!ready){ready=true;clearTimeout(timer);timer=setTimeout(()=>finish({ok:false,reason:"limit"}),10000);onReady?.();return;}
   if(data.type==="result"&&ready&&typeof data.ok==="boolean"&&typeof data.text==="string"&&typeof data.truncated==="boolean"){finish({ok:data.ok,text:data.text.slice(0,PYTHON_MAX_OUTPUT),truncated:data.truncated||data.text.length>PYTHON_MAX_OUTPUT,plots:Array.isArray(data.plots)?data.plots.slice(0,2).filter(validPythonPlot):[]});return;}
   if(data.type==="unavailable")finish({ok:false,reason:ready&&data.stage==="execution-timeout"?"limit":"unavailable"});
  }
  timer=setTimeout(()=>finish({ok:false,reason:"unavailable"}),10000);
  onProgress?.("frame");
  signal.addEventListener("abort",stop,{once:true});window.addEventListener("message",receive);
  frame.addEventListener("load",ping,{once:true});
  frame.addEventListener("error",()=>finish({ok:false,reason:"unavailable"}),{once:true});
  if(signal.aborted){stop();return;}
  try{document.body.append(frame);ping();if(!dispatched&&!settled)probe=setInterval(ping,250);}catch{finish({ok:false,reason:"unavailable"});}
 });
}
