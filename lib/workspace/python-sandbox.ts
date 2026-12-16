import {createHash} from "node:crypto";
export const PYTHON_CDN="https://cdn.jsdelivr.net/pyodide/v0.29.3/full/";
export const PYTHON_WORKER_SOURCE=String.raw`
const CDN="https://cdn.jsdelivr.net/pyodide/v0.29.3/full/";
const send=self.postMessage.bind(self);
let started=false;
self.onmessage=async(event)=>{
 if(started)return;started=true;
 const {source,stdin,packages,file}=event.data||{};
 if(file!=null&&(!["data.csv","data.xlsx"].includes(file.name)||!(file.bytes instanceof Uint8Array)||file.bytes.length<1||file.bytes.length>2097152))return;
 if(typeof source!=="string"||source.length>12000||typeof stdin!=="string"||stdin.length>4000||!Array.isArray(packages)||packages.some(p=>!["numpy","pandas","matplotlib","python-calamine"].includes(p)))return;
 let output="",truncated=false;
 const append=(value)=>{const text=String(value)+"\n";const available=Math.max(0,8000-output.length);output+=text.slice(0,available);if(text.length>available)truncated=true;};
 try{
  send({type:"loading",stage:"interpreter"});
  importScripts(CDN+"pyodide.js");
  const py=await self.loadPyodide({indexURL:CDN,stdout:append,stderr:append});
  if(packages.length){send({type:"loading",stage:"packages"});await py.loadPackage(packages);}
  if(file){py.FS.mkdir("/data");py.FS.writeFile("/data/"+file.name,file.bytes);}
  // Import selected libraries during the bounded startup phase, not the user-code
  // execution window. pyplot initializes its backend and font cache on first import.
  // Do not execute any user-supplied source during startup.
  if(packages.includes("numpy"))py.runPython("__import__('numpy'); None");
  if(packages.includes("pandas"))py.runPython("__import__('pandas'); None");
  if(packages.includes("matplotlib"))py.runPython("import matplotlib\nmatplotlib.use(\"Agg\")\n__import__('matplotlib.pyplot'); None");
  const lines=stdin.split(/\r?\n/);let cursor=0;
  py.setStdin({stdin:()=>cursor<lines.length?lines[cursor++]:null});
  // Reject out-of-policy fetches before handing them to the browser. Some WebKit
  // worker requests remain pending instead of rejecting promptly under CSP.
  // This is a usability guard; the opaque-origin CSP remains the security boundary.
  const nativeFetch=self.fetch.bind(self);
  const cdnURL=new URL(CDN);
  self.fetch=async(input,init)=>{
   let url;
   try{url=new URL(input instanceof Request?input.url:String(input),self.location.href);}
   catch{throw new TypeError("Python network request blocked");}
   if(url.origin!==cdnURL.origin||url.protocol!=="https:"||url.username||url.password||!url.pathname.startsWith(cdnURL.pathname))
    throw new TypeError("Python network request blocked");
   return nativeFetch(input,init);
  };
  send({type:"ready"});
  try{
   const result=await py.runPythonAsync(source);
   if(result&&typeof result.destroy==="function")result.destroy();
   const plots=[];
   if(packages.includes("matplotlib")){
    try{
     py.runPython("import matplotlib.pyplot as _nx_plt\nfor _nx_i, _nx_n in enumerate(_nx_plt.get_fignums()[:2]):\n    _nx_f = _nx_plt.figure(_nx_n)\n    _nx_f.set_size_inches(8, 5)\n    _nx_f.savefig('/tmp/nexus-plot-'+str(_nx_i)+'.png', dpi=100, format='png')");
     for(let i=0;i<2;i++){try{const bytes=py.FS.readFile("/tmp/nexus-plot-"+i+".png");if(bytes.length<=524288)plots.push(bytes);else truncated=true;}catch{}}
    }catch{append("Plot output could not be captured.");}
   }
   send({type:"result",ok:true,text:output.trimEnd(),truncated,plots});
  }catch(error){append(error?.message||"Python error");send({type:"result",ok:false,text:output.trimEnd(),truncated});}
 }catch{send({type:"unavailable",stage:"runtime-load"});}
};
`;
export const PYTHON_FRAME_SCRIPT=`
(()=>{const workerSource=${JSON.stringify(PYTHON_WORKER_SOURCE)};
let worker=null,url=null,started=false,finished=false,ready=false,timer=null;
const cleanup=()=>{if(timer!==null){clearTimeout(timer);timer=null;}if(worker){worker.terminate();worker=null;}if(url){URL.revokeObjectURL(url);url=null;}};
const notify=(origin,data)=>parent.postMessage(data,origin);
addEventListener("message",event=>{
 if(event.source!==parent||started||finished)return;
 if(event.origin==="null"||!/^https?:\\/\\//.test(event.origin))return;
 if(event.data?.type==="nexus-python-ping"&&typeof event.data.id==="string"&&event.data.id.length<=80){notify(event.origin,{type:"frame-ready",id:event.data.id});return;}
 if(event.data?.type!=="nexus-python-run")return;
 const {id,source,stdin,packages,file}=event.data;
 if(file!=null&&(!["data.csv","data.xlsx"].includes(file.name)||!(file.bytes instanceof Uint8Array)||file.bytes.length<1||file.bytes.length>2097152))return;
 if(typeof id!=="string"||id.length>80||typeof source!=="string"||source.length>12000||typeof stdin!=="string"||stdin.length>4000||!Array.isArray(packages)||packages.length>4||packages.some(p=>!["numpy","pandas","matplotlib","python-calamine"].includes(p)))return;
 started=true;
 const origin=event.origin;
 const fail=(stage)=>{if(finished)return;finished=true;notify(origin,{id,type:"unavailable",stage});cleanup();};
 try{
  url=URL.createObjectURL(new Blob([workerSource],{type:"text/javascript"}));worker=new Worker(url);
  timer=setTimeout(()=>fail("startup-timeout"),85000);
  notify(origin,{id,type:"loading",stage:"worker"});
  worker.onmessage=e=>{
   const d=e.data;
   if(finished)return;
   if(d?.type==="loading"){notify(origin,{id,type:"loading",stage:d.stage});return;}
   if(d?.type==="ready"){if(ready)return;ready=true;if(timer!==null)clearTimeout(timer);timer=setTimeout(()=>fail("execution-timeout"),10000);notify(origin,{id,type:"ready"});return;}
   if(d?.type==="result"&&typeof d.ok==="boolean"&&typeof d.text==="string"&&typeof d.truncated==="boolean"){notify(origin,{id,type:"result",ok:d.ok,text:d.text.slice(0,8000),truncated:d.truncated||d.text.length>8000,plots:Array.isArray(d.plots)?d.plots.slice(0,2).filter(p=>p instanceof Uint8Array&&p.length<=524288):[]});}
   else {fail(d?.stage||"runtime");return;}
   finished=true;cleanup();
  };
  worker.onerror=()=>fail("worker-error");
  worker.onmessageerror=()=>fail("worker-message");
  worker.postMessage({source,stdin,packages,file});
 }catch{fail("worker-create");}
});
addEventListener("pagehide",()=>{finished=true;cleanup();});
})();
`;
export function pythonSandboxPolicy(){
 const hash=createHash("sha256").update(PYTHON_FRAME_SCRIPT).digest("base64");
 return ["default-src 'none'","script-src 'sha256-"+hash+"' 'wasm-unsafe-eval' "+PYTHON_CDN,"connect-src "+PYTHON_CDN,"worker-src blob:","frame-src 'none'","object-src 'none'","base-uri 'none'","form-action 'none'","frame-ancestors 'self'","sandbox allow-scripts"].join("; ");
}
export function pythonSandboxHtml(){return "<!doctype html><html lang=\"en\"><meta charset=\"utf-8\"><title>Python sandbox</title><script>"+PYTHON_FRAME_SCRIPT+"</script></html>";}
