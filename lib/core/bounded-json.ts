/** Bound declared and decoded bytes independently. Abort pending reads even
 * when the transport ignores the signal or stalls during cancellation. */
export async function readBoundedJson(response:Response,maxBytes:number,signal?:AbortSignal):Promise<unknown>{
 const fail=()=>new Error("INVALID_JSON_RESPONSE");
 if(!Number.isSafeInteger(maxBytes)||maxBytes<=0||!response.ok||!response.body||signal?.aborted){
  void response.body?.cancel().catch(()=>{});
  throw fail();
 }
 const reader=response.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});
 let bytes=0,raw="",finished=false;
 const abort=()=>{void reader.cancel().catch(()=>{});};
 signal?.addEventListener("abort",abort,{once:true});
 try{
  if(signal?.aborted)throw fail();
  const length=response.headers.get("content-length");
  if(length!==null&&/^\d+$/.test(length)&&Number(length)>maxBytes)throw fail();
  while(true){
   const {done,value}=await reader.read();
   if(signal?.aborted)throw fail();
   if(done){finished=true;break;}
   bytes+=value.byteLength;
   if(bytes>maxBytes)throw fail();
   raw+=decoder.decode(value,{stream:true});
  }
  raw+=decoder.decode();
  return JSON.parse(raw);
 }catch{throw fail();}
 finally{
  signal?.removeEventListener("abort",abort);
  if(!finished)abort();
  reader.releaseLock();
 }
}
