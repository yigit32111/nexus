/** Bounded byte-preserving input for signed requests. No JSON parsing before authentication. */
export type RawBodyResult={ok:true;bytes:Uint8Array}|{ok:false;status:number};
export async function readRawBody(req:Request,maxBytes:number,timeoutMs=10000):Promise<RawBodyResult>{
 const reject=(status:number):RawBodyResult=>({ok:false,status});
 const declared=req.headers.get("content-length");
 if(declared!==null&&(!/^\d+$/.test(declared)||!Number.isSafeInteger(Number(declared))))return reject(400);
 if(declared!==null&&Number(declared)>maxBytes)return reject(413);
 if(!req.body)return reject(400);
 const reader=req.body.getReader();
 const chunks:Uint8Array[]=[];
 let size=0,expired=false,aborted=false;
 const cancel=()=>{void reader.cancel().catch(()=>{});};
 const abort=()=>{aborted=true;cancel();};
 const timer=setTimeout(()=>{expired=true;cancel();},timeoutMs);
 req.signal.addEventListener("abort",abort,{once:true});
 try{
  if(req.signal.aborted){abort();return reject(400);}
  while(true){
   const {done,value}=await reader.read();
   if(expired)return reject(408);
   if(aborted)return reject(400);
   if(done)break;
   size+=value.byteLength;
   if(size>maxBytes){cancel();return reject(413);}
   chunks.push(value);
  }
  if(declared!==null&&size!==Number(declared))return reject(400);
  const bytes=new Uint8Array(size);
  let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  return {ok:true,bytes};
 }catch{cancel();return reject(expired?408:400);}
 finally{clearTimeout(timer);req.signal.removeEventListener("abort",abort);reader.releaseLock();}
}
