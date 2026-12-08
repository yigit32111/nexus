import {execFile} from "node:child_process";
import {mkdtemp,writeFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {WorkGate} from "./work-gate.ts";
import type {ExtractedPdf} from "./pdf-text.ts";
const runtime=globalThis as typeof globalThis&{__nexusPdfOcrGateV1?:WorkGate};
const gate=runtime.__nexusPdfOcrGateV1??=new WorkGate(1);
const PAGE_BUDGET=2,MAX_TEXT=12000;
type Recognizer=(buffer:Uint8Array,page:number,signal:AbortSignal)=>Promise<string>;

// Fixed executables and arguments; no shell, user-supplied paths or external services.
// Keep disabled unless the deployment has a dedicated restricted process environment.
function execute(program:string,args:string[],signal:AbortSignal,maxBuffer:number,encoding:"buffer"|"utf8"):Promise<Buffer|string>{
 return new Promise((resolve,reject)=>{
  execFile(program,args,{encoding,timeout:8000,maxBuffer,signal,killSignal:"SIGKILL",windowsHide:true,
    env:{NODE_ENV:"production",PATH:"/usr/bin:/bin",LANG:"C.UTF-8",OMP_THREAD_LIMIT:"1"}},
   (error,stdout)=>error?reject(error):resolve(stdout));
 });
}
async function recognize(buffer:Uint8Array,page:number,signal:AbortSignal):Promise<string>{
 if(!Number.isSafeInteger(page)||page<1||page>50||buffer.byteLength>8*1024*1024)throw Error("OCR bounds");
 const dir=await mkdtemp(join(tmpdir(),"nexus-ocr-"));
 try{
  const input=join(dir,"input.pdf"),image=join(dir,"page.png");
  await writeFile(input,buffer,{mode:0o600,flag:"wx"});
  // Single raster, bounded long edge; output is capped before writing to disk.
  const png=await execute("/usr/bin/pdftoppm",["-f",String(page),"-l",String(page),"-singlefile","-scale-to","1600","-png",input],signal,8*1024*1024,"buffer");
  if(!Buffer.isBuffer(png)||png.length<24||!png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))throw Error("OCR image");
  const width=png.readUInt32BE(16),height=png.readUInt32BE(20);
  if(!width||!height||width>1600||height>1600)throw Error("OCR dimensions");
  await writeFile(image,png,{mode:0o600,flag:"wx"});
  const text=await execute("/usr/bin/tesseract",[image,"stdout","-l","tur+eng","--psm","3"],signal,128*1024,"utf8");
  return String(text).trim().slice(0,MAX_TEXT);
 }finally{await rm(dir,{recursive:true,force:true});}
}
export function createPdfOcrExtractor(
 extract:(buffer:Uint8Array)=>Promise<ExtractedPdf>,
 options:{enabled:boolean;signal?:AbortSignal;recognize?:Recognizer},
){
 let remaining=PAGE_BUDGET;
 return async(buffer:Buffer):Promise<ExtractedPdf>=>{
  const result=await extract(buffer);
  if(!options.enabled||!remaining||options.signal?.aborted)return result;
  const pages=result.pages.map(p=>({...p}));
  let changed=false;
  for(const p of pages){
   if(!remaining||options.signal?.aborted)break;
   // Only empty text layers are candidates. Blank pages may also match.
   if(p.text.trim())continue;
   remaining--;
   const deadline=AbortSignal.timeout(12000);
   const signal=options.signal?AbortSignal.any([options.signal,deadline]):deadline;
   try{
    const text=await gate.run(()=>(options.recognize??recognize)(buffer,p.number,signal));
    if(!signal.aborted&&text.trim()){p.text=text.trim().slice(0,MAX_TEXT);p.ocr=true;changed=true;}
   }catch{
    // OCR absence, timeout or overload must not discard other extracted PDF text.
   }
  }
  if(!changed)return result;
  return {...result,pages,text:pages.map(p=>p.text).join("\n\n").trim()};
 };
}
