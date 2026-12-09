/** Read-only OpenAI connection probe. No model inference or user data is sent. */
export const OPENAI_MODELS_URL="https://api.openai.com/v1/models";
export type OpenAIReadiness={configured:boolean;status:"not_configured"|"connected"|"unauthorized"|"rate_limited"|"unavailable";modelCount?:number;inferenceEnabled:false};
export async function checkOpenAIReadiness(key:string|undefined,fetcher:typeof fetch=fetch):Promise<OpenAIReadiness>{
 if(!key?.trim())return {configured:false,status:"not_configured",inferenceEnabled:false};
 const result=(status:OpenAIReadiness["status"],modelCount?:number):OpenAIReadiness=>({configured:true,status,...(modelCount===undefined?{}:{modelCount}),inferenceEnabled:false});
 try{
  const response=await fetcher(OPENAI_MODELS_URL,{method:"GET",headers:{Authorization:"Bearer "+key.trim(),Accept:"application/json"},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000)});
  if(response.status===401||response.status===403){await response.body?.cancel().catch(()=>{});return result("unauthorized");}
  if(response.status===429){await response.body?.cancel().catch(()=>{});return result("rate_limited");}
  if(!response.ok){await response.body?.cancel().catch(()=>{});return result("unavailable");}
  const reader=response.body?.getReader();
  if(!reader)return result("unavailable");
  const decoder=new TextDecoder("utf-8",{fatal:true});let text="",size=0;
  try{
   while(true){
    const {done,value}=await reader.read();
    if(done)break;
    size+=value.byteLength;
    if(size>1024*1024){void reader.cancel().catch(()=>{});return result("unavailable");}
    text+=decoder.decode(value,{stream:true});
   }
   text+=decoder.decode();
  }finally{reader.releaseLock();}
  const payload=JSON.parse(text);
  if(!Array.isArray(payload?.data))return result("unavailable");
  const ids=new Set(payload.data.map((row:unknown)=>row&&typeof row==="object"&&"id" in row&&typeof row.id==="string"?row.id:null).filter(Boolean));
  return result("connected",ids.size);
 }catch{return result("unavailable");}
}
