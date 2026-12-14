import {createHash} from "node:crypto";
export const PYTHON_CDN="https://cdn.jsdelivr.net/pyodide/v0.29.3/full/";
const workerSource=String.raw`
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
  importScripts(CDN+"pyodide.js");
  const py=await self.loadPyodide({indexURL:CDN,stdout:append,stderr:append});
  if(packages.length)await py.loadPackage(packages);
  if(file){py.FS.mkdir("/data");py.FS.writeFile("/data/"+file.name,file.bytes);}
  if(packages.includes("matplotlib"))py.runPython("import matplotlib\nmatplotlib.use(\"Agg\")");
  const lines=stdin.split(/\r?\n/);let cursor=0;
  py.setStdin({stdin:()=>cursor<lines.length?lines[cursor++]:null});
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
 }catch{send({type:"unavailable"});}
};
`;
export const PYTHON_FRAME_SCRIPT=`
(()=>{const workerSource=${JSON.stringify(workerSource)};
let worker=null,started=false;
const notify=(origin,data)=>parent.postMessage(data,origin);
addEventListener("message",event=>{
 if(event.source!==parent||started||event.data?.type!=="nexus-python-run")return;
 if(event.origin==="null"||!/^https?:\\/\\//.test(event.origin))return;
 const {id,source,stdin,packages,file}=event.data;
 if(file!=null&&(!["data.csv","data.xlsx"].includes(file.name)||!(file.bytes instanceof Uint8Array)||file.bytes.length<1||file.bytes.length>2097152))return;
 if(typeof id!=="string"||id.length>80||typeof source!=="string"||source.length>12000||typeof stdin!=="string"||stdin.length>4000||!Array.isArray(packages)||packages.length>4||packages.some(p=>!["numpy","pandas","matplotlib","python-calamine"].includes(p)))return;
 started=true;
 const origin=event.origin;
 let url;
 try{
  url=URL.createObjectURL(new Blob([workerSource],{type:"text/javascript"}));worker=new Worker(url);
  worker.onmessage=e=>{
   const d=e.data;
   if(d?.type==="ready"){notify(origin,{id,type:"ready"});return;}
   if(d?.type==="result"&&typeof d.ok==="boolean"&&typeof d.text==="string"&&typeof d.truncated==="boolean"){notify(origin,{id,type:"result",ok:d.ok,text:d.text.slice(0,8000),truncated:d.truncated||d.text.length>8000,plots:Array.isArray(d.plots)?d.plots.slice(0,2).filter(p=>p instanceof Uint8Array&&p.length<=524288):[]});}
   else notify(origin,{id,type:"unavailable"});
   worker.terminate();worker=null;
  };
  worker.onerror=()=>{notify(origin,{id,type:"unavailable"});worker?.terminate();worker=null;};
  worker.postMessage({source,stdin,packages,file});
 }catch{notify(origin,{id,type:"unavailable"});}finally{if(url)URL.revokeObjectURL(url);}
});
addEventListener("pagehide",()=>worker?.terminate());
})();
`;
export function pythonSandboxPolicy(){
 const hash=createHash("sha256").update(PYTHON_FRAME_SCRIPT).digest("base64");
 return ["default-src 'none'","script-src 'sha256-"+hash+"' 'wasm-unsafe-eval' "+PYTHON_CDN,"connect-src "+PYTHON_CDN,"worker-src blob:","frame-src 'none'","object-src 'none'","base-uri 'none'","form-action 'none'","frame-ancestors 'self'","sandbox allow-scripts"].join("; ");
}
export function pythonSandboxHtml(){return "<!doctype html><html lang=\"en\"><meta charset=\"utf-8\"><title>Python sandbox</title><script>"+PYTHON_FRAME_SCRIPT+"</script></html>";}
