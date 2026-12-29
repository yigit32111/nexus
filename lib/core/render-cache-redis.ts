import {createConnection} from "node:net";
import {allowedAutoHealthCommand} from "./auto-health-commands.ts";
type Env=Record<string,string|undefined>;
const limit=65536;
let active=0;
export function renderCacheHost(env:Env):string|undefined{
 const url=env.NEXUS_RENDER_CACHE_REDIS_URL;
 if(!url)return undefined;
 // Only explicit Render internal service names; no public hosts, credentials or paths.
 return /^redis:\/\/red-[a-z0-9]{10,40}:6379\/?$/.test(url)?new URL(url).hostname:undefined;
}
export function cacheEncryptionKey(env:Env){
 return env.NEXUS_RENDER_CACHE_REDIS_URL?env.NEXUS_RENDER_CACHE_ENCRYPTION_KEY:env.NEXUS_CACHE_ENCRYPTION_KEY;
}
const keyPattern=/^nexus:(response|research|health):v1:[a-f0-9]{64}$/;
export function allowedCacheCommand(args:string[]){
 if(/^nexus:public:v1:[a-f0-9]{64}$/.test(args[1]??""))return (args[0]==="GET"&&args.length===2)||(args[0]==="SET"&&args[3]==="PX"&&((args.length===5&&args[4]==="120000"&&Buffer.byteLength(args[2]??"")<=8192)||(args.length===6&&args[2]==="lock"&&args[4]==="500"&&args[5]==="NX")));
 if(args[0]==="EVAL")return allowedAutoHealthCommand(args);
 return keyPattern.test(args[1]??"")&&(
  (args[0]==="GET"&&args.length===2)||
  (args[0]==="SET"&&Buffer.byteLength(args[2]??"")<=limit&&args[3]==="PX"&&
   ((args.length===5&&args[4]==="120000"&&!args[1].startsWith("nexus:health:"))||
    (args.length===6&&args[4]==="30000"&&args[5]==="NX"&&args[1].startsWith("nexus:health:")))));
}
export function parseCacheReply(data:Buffer):{done:false}|{done:true;value:string|null|undefined}{
 const bad={done:true,value:undefined} as const;
 if(data.length>limit+64)return bad;
 const end=data.indexOf("\r\n");
 if(end<0)return data.length>64?bad:{done:false};
 const head=data.subarray(0,end).toString("ascii");
 if(head==="+OK"||head==="$-1")return data.length===end+2?{done:true,value:head==="+OK"?"OK":null}:bad;
 if(!/^\$(0|[1-9][0-9]{0,5})$/.test(head))return bad;
 const bytes=Number(head.slice(1)),total=end+2+bytes+2;
 if(bytes>limit||data.length>total)return bad;
 if(data.length<total)return {done:false};
 if(data.subarray(total-2).toString("ascii")!=="\r\n")return bad;
 try{return {done:true,value:new TextDecoder("utf-8",{fatal:true}).decode(data.subarray(end+2,total-2))};}catch{return bad;}
}
export async function renderCacheCommand(host:string,args:string[],signal:AbortSignal,dial:typeof createConnection=createConnection):Promise<unknown>{
 if(signal.aborted||active>=8||!/^red-[a-z0-9]{10,40}$/.test(host)||!allowedCacheCommand(args))return undefined;
 active++;
 try{
  return await new Promise(resolve=>{
   const socket=dial({host,port:6379});
   let settled=false,data=Buffer.alloc(1024),used=0;
   const finish=(value:unknown)=>{
    if(settled)return;settled=true;clearTimeout(timer);signal.removeEventListener("abort",abort);socket.destroy();resolve(value);
   };
   const abort=()=>finish(undefined);
   const timer=setTimeout(abort,500);
   signal.addEventListener("abort",abort,{once:true});
   socket.on("error",abort);socket.on("close",abort);socket.on("end",abort);
   socket.on("data",(chunk:Buffer)=>{
    if(settled)return;
    const required=used+chunk.length;
    if(required>limit+64)return abort();
    if(required>data.length){
     const next=Buffer.alloc(Math.min(limit+64,Math.max(required,data.length*2)));
     data.copy(next,0,0,used);data=next;
    }
    chunk.copy(data,used);used=required;
    const result=parseCacheReply(data.subarray(0,used));
    if(result.done)finish(result.value);
   });
   socket.once("connect",()=>{
    if(signal.aborted)return abort();
    const request="*"+args.length+"\r\n"+args.map(x=>"$"+Buffer.byteLength(x)+"\r\n"+x+"\r\n").join("");
    socket.write(request);
   });
   if(signal.aborted)abort();
  });
 }catch{return undefined;}finally{active--;}
}
