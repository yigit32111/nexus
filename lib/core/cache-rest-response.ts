/** Read bounded JSON from optional cache transports. Early failures release the body
 * without waiting for a remote cancellation acknowledgement. */
export async function readCacheRestResult(response:Response,maxBytes:number,signal:AbortSignal):Promise<unknown>{
 if(!response.ok||!response.body||signal.aborted){
  void response.body?.cancel().catch(()=>{});
  return undefined;
 }
 const reader=response.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});
 let total=0,text="",finished=false;
 try{
  while(!signal.aborted){
   const {done,value}=await reader.read();
   if(signal.aborted)return undefined;
   if(done){
    finished=true;
    const parsed=JSON.parse(text+decoder.decode());
    return parsed&&typeof parsed==="object"&&!Array.isArray(parsed)&&Object.keys(parsed).length===1&&Object.hasOwn(parsed,"result")?parsed.result:undefined;
   }
   total+=value.byteLength;
   if(total>maxBytes)return undefined;
   text+=decoder.decode(value,{stream:true});
  }
 }catch{return undefined;}
 finally{
  if(!finished)void reader.cancel().catch(()=>{});
  reader.releaseLock();
 }
}
