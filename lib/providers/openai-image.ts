export const IMAGE_MODEL="gpt-image-2.6-flare";
export const IMAGE_RESERVATION=250000;
export const IMAGE_SIZES=["1024x1024","1536x1024","1024x1536"] as const;
export type ImageRequest={prompt:string;size:typeof IMAGE_SIZES[number]};
export function parseImageRequest(raw:unknown):ImageRequest|null{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const v=raw as Record<string,unknown>;
 if(Object.keys(v).length!==2||typeof v.prompt!=="string"||!v.prompt.trim()||v.prompt.length>800||!IMAGE_SIZES.some(s=>s===v.size))return null;
 return {prompt:v.prompt.trim(),size:v.size as ImageRequest["size"]};
}
async function boundedJSON(response:Response,limit:number){
 const reader=response.body?.getReader();if(!reader)throw Error("empty_response");
 const chunks:Uint8Array[]=[];let size=0;
 try{
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){void reader.cancel().catch(()=>{});throw Error("response_limit");}chunks.push(value);}
  return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(chunks)));
 }finally{reader.releaseLock();}
}
export async function generateOpenAIImage(request:ImageRequest,key:string,signal:AbortSignal,fetcher:typeof fetch=fetch){
 const response=await fetcher("https://api.openai.com/v1/images/generations",{
  method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},cache:"no-store",redirect:"error",
  signal:AbortSignal.any([signal,AbortSignal.timeout(120000)]),
  body:JSON.stringify({model:IMAGE_MODEL,prompt:request.prompt,size:request.size,n:1,quality:"medium",output_format:"jpeg",output_compression:85,moderation:"auto"})
 });
 if(!response.ok){void response.body?.cancel().catch(()=>{});return {ok:false as const,status:response.status===429?429:response.status===400?400:502};}
 const data=await boundedJSON(response,10*1024*1024);
 const b64=data?.data?.[0]?.b64_json;
 if(!Array.isArray(data?.data)||data.data.length!==1||typeof b64!=="string"||b64.length>9*1024*1024||! /^[A-Za-z0-9+/]+={0,2}$/.test(b64))return {ok:false as const,status:502};
 const bytes=Buffer.from(b64,"base64");
 if(bytes.length<4||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255||bytes.at(-2)!==255||bytes.at(-1)!==217)return {ok:false as const,status:502};
 return {ok:true as const,bytes};
}
