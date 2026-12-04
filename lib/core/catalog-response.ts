/** Read only a bounded catalog body, including when Content-Length is absent or misleading. */
export async function readCatalogResponse(response:Response,maxBytes=8*1024*1024):Promise<{data:unknown[]}>{
 const fail=()=>new Error("CORE_CATALOG");
 if(!Number.isSafeInteger(maxBytes)||maxBytes<=0||!response.ok||!response.body){
  await response.body?.cancel().catch(()=>{});
  throw fail();
 }
 const reader=response.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});
 let bytes=0,raw="",finished=false;
 try{
  const length=response.headers.get("content-length");
  if(length!==null&&/^\d+$/.test(length)&&Number(length)>maxBytes)throw fail();
  while(true){
   const {done,value}=await reader.read();
   if(done){finished=true;break;}
   bytes+=value.byteLength;
   if(bytes>maxBytes)throw fail();
   raw+=decoder.decode(value,{stream:true});
  }
  raw+=decoder.decode();
  const payload:unknown=JSON.parse(raw);
  if(!payload||typeof payload!=="object"||!Array.isArray((payload as {data?:unknown}).data))throw fail();
  return payload as {data:unknown[]};
 }catch{throw fail();}
 finally{
  if(!finished)await reader.cancel().catch(()=>{});
  reader.releaseLock();
 }
}
