import {imageCostMicrousd} from "./image-usage.ts";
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
 return readImageResponse(response);
}
export type ImageResult=({ok:true;bytes:Buffer}|{ok:false;status:number;code?:string})&{costMicrousd?:number};
export async function readImageResponse(response:Response,trackCost=false):Promise<ImageResult>{
 if(!response.ok){
  const status=response.status===429?429:response.status===402?402:response.status===400?400:502;
  if(trackCost){void response.body?.cancel().catch(()=>{});return {ok:false,status};}
  let providerCode="";
  try{const body=await boundedJSON(response,16384);if(typeof body?.error?.code==="string")providerCode=body.error.code;}catch{/* never expose raw upstream data */}
  const code=providerCode==="insufficient_quota"?"openai_quota":providerCode==="model_not_found"?"openai_model_access":response.status===401?"openai_key_invalid":response.status===403?"openai_access_denied":response.status===429?"openai_rate_limit":undefined;
  return {ok:false,status,...(code?{code}:{})};
 }
 const data=await boundedJSON(response,10*1024*1024);
 const cost=trackCost?imageCostMicrousd(data?.usage):undefined;
 const usage=cost===undefined?{}:{costMicrousd:cost};
 const b64=data?.data?.[0]?.b64_json;
 if(!Array.isArray(data?.data)||data.data.length!==1||typeof b64!=="string"||b64.length>9*1024*1024||! /^[A-Za-z0-9+/]+={0,2}$/.test(b64))return {ok:false as const,status:502,...usage};
 const bytes=Buffer.from(b64,"base64");
 if(bytes.length<4||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255||bytes.at(-2)!==255||bytes.at(-1)!==217)return {ok:false as const,status:502,...usage};
 return {ok:true as const,bytes,...usage};
}

export const MAX_EDIT_BYTES=2*1024*1024;
export type EditRequest=ImageRequest&{image:Uint8Array;mime:"image/jpeg"|"image/png"};
/** Only a single bounded PNG/JPEG upload; no URLs, file IDs or arbitrary model parameters. */
export function parseEditRequest(raw:unknown):EditRequest|null{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const v=raw as Record<string,unknown>;
 if(Object.keys(v).length!==3||typeof v.image!=="string"||v.image.length>Math.ceil(MAX_EDIT_BYTES/3)*4+32)return null;
 const request=parseImageRequest({prompt:v.prompt,size:v.size});
 if(!request)return null;
 const match=v.image.match(/^data:(image\/(?:jpeg|png));base64,([A-Za-z0-9+/]+={0,2})$/);
 if(!match||match[2].length%4!==0)return null;
 const image=Buffer.from(match[2],"base64");
 if(!image.length||image.length>MAX_EDIT_BYTES||image.toString("base64")!==match[2])return null;
 const mime=match[1] as EditRequest["mime"];
 if(mime==="image/jpeg"&&(image.length<6||image[0]!==255||image[1]!==216||image[2]!==255||image.at(-2)!==255||image.at(-1)!==217))return null;
 if(mime==="image/png"){
  if(image.length<33||!image.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||image.toString("ascii",12,16)!=="IHDR")return null;
  const w=image.readUInt32BE(16),h=image.readUInt32BE(20);
  if(!w||!h||w>4096||h>4096||w*h>8000000)return null;
 }
 return {...request,image,mime};
}
export async function editOpenAIImage(request:EditRequest,key:string,signal:AbortSignal,fetcher:typeof fetch=fetch){
 const form=new FormData();
 form.append("image",new Blob([Uint8Array.from(request.image)],{type:request.mime}),request.mime==="image/png"?"input.png":"input.jpg");
 for(const [name,value] of Object.entries({model:IMAGE_MODEL,prompt:request.prompt,size:request.size,n:"1",quality:"medium",output_format:"jpeg",output_compression:"85",moderation:"auto"}))form.append(name,value);
 const response=await fetcher("https://api.openai.com/v1/images/edits",{method:"POST",headers:{Authorization:"Bearer "+key},body:form,cache:"no-store",redirect:"error",signal:AbortSignal.any([signal,AbortSignal.timeout(120000)])});
 return readImageResponse(response);
}
