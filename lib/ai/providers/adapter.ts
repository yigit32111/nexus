import {PersonalError,validModel,type Model,type Provider,type Turn,type Usage,type Rate} from "../types.ts";
import {readBoundedJson} from "../../core/bounded-json.ts";
import {readSseData} from "../../core/sse-data.ts";
import {headers,registry} from "./registry.ts";

type Json=Record<string,unknown>;
const object=(v:unknown):Json=>v&&typeof v==="object"&&!Array.isArray(v)?v as Json:{};
const count=(v:unknown)=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0&&v<=2147483647?v:undefined;
const str=(v:unknown)=>typeof v==="string"?v:"";
export function normalizeError(status:number,code?:unknown){
 if(code==="key_revoked")return new PersonalError("REVOKED_API_KEY");
 if(code==="insufficient_quota"||status===402)return new PersonalError("INSUFFICIENT_BALANCE");
 if(status===401||code==="authentication_error"||code==="invalid_api_key")return new PersonalError("INVALID_API_KEY");
 if(status===403||code==="permission_error")return new PersonalError("MODEL_ACCESS_DENIED");
 if(status===404)return new PersonalError("MODEL_NOT_FOUND");
 if(status===429||code==="rate_limit_error"||code==="rate_limit_exceeded")return new PersonalError("RATE_LIMIT_EXCEEDED");
 if(status===408||status===504)return new PersonalError("CONNECTION_TIMEOUT");
 return new PersonalError(status>=500?"PROVIDER_UNAVAILABLE":"MODEL_NOT_AVAILABLE");
}
export function normalizeUsage(data:unknown):Usage{
 const u=object(data);
 const cached=count(object(u.prompt_tokens_details).cached_tokens??u.prompt_cache_hit_tokens??u.cache_read_input_tokens);
 const input=count(u.prompt_tokens??u.input_tokens);
 const output=count(u.completion_tokens??u.output_tokens);
 const reported=typeof u.cost==="number"&&Number.isFinite(u.cost)&&u.cost>=0&&u.cost<=100000?Math.ceil(u.cost*1e6):undefined;
 return {input:input===undefined?undefined:count(input+(count(u.cache_read_input_tokens)??0)+(count(u.cache_creation_input_tokens)??0)),output,cached,reported};
}
export function estimateCost(rate:Rate|undefined,input?:number,output?:number){
 if(!rate||input===undefined||output===undefined)return null;
 const amount=Math.ceil(rate.input*input+rate.output*output);
 return Number.isSafeInteger(amount)&&amount>=0?amount:null;
}
export function getModelCapabilities(p:Provider,raw:unknown):Model|undefined{
 const m=object(raw);
 const id=str(m.id??m.name).replace(/^models\//,"");
 if(!validModel(id)||/embedding|moderation|image-gen|dall-e|whisper|realtime|transcrib|tts|audio|rerank|guard|^sora|^veo|^imagen/i.test(id))return;
 if(p==="openai"&&(!/^(gpt-|o[1-9])/.test(id)||/-(image|search|codex|deep-research|pro)(-|$)/i.test(id)))return;
 if(p==="gemini"&&/-(live|image|robotics|computer-use)(-|$)/i.test(id))return;
 if(m.active===false||m.deprecated===true)return;
 const outputs=object(m.architecture).output_modalities;
 if(Array.isArray(outputs)&&!outputs.includes("text"))return;
 if(p==="gemini"&&(!id.startsWith("gemini-")||!Array.isArray(m.supportedGenerationMethods)||!m.supportedGenerationMethods.includes("generateContent")))return;
 if(p==="together"&&m.type!=="chat")return;
 if(p==="mistral"&&object(m.capabilities).completion_chat===false)return;
 const params=Array.isArray(m.supported_parameters)?m.supported_parameters:undefined;
 const modalities=object(m.architecture).input_modalities;
 const pricing=object(m.pricing);
 const rate=p==="openrouter"&&[pricing.prompt,pricing.completion].every(v=>typeof v==="string"&&/^\d+(\.\d+)?$/.test(v)&&Number(v)<=1)
  ?{input:Number(pricing.prompt)*1e6,output:Number(pricing.completion)*1e6}:undefined;
 return {id,context:count(m.context_length??m.inputTokenLimit??m.max_context_length??m.context_window??m.max_input_tokens),vision:Array.isArray(modalities)?modalities.includes("image"):undefined,tools:params?.includes("tools"),reasoning:params?.includes("reasoning"),rate};
}
export function normalizeResponse(raw:unknown){
 const value=object(raw);
 if(value.error||value.type==="error"){
  const error=object(value.error);
  throw normalizeError(count(error.code)??502,error.code??error.type);
 }
 const choice=object(Array.isArray(value.choices)?value.choices[0]:null);
 const delta=object(value.delta);
 const text=str(object(choice.delta??choice.message).content)||str(delta.text)||
  (Array.isArray(value.content)?value.content.map(x=>str(object(x).text)).join(""):"");
 const reason=choice.finish_reason??value.stop_reason??delta.stop_reason;
 if(reason&& !["stop","end_turn","stop_sequence","length","max_tokens"].includes(String(reason)))throw new PersonalError("STREAM_INTERRUPTED");
 return {text,usage:normalizeUsage(value.usage??object(value.message).usage??object(value.x_groq).usage),done:value.type==="message_stop",limited:reason==="length"||reason==="max_tokens"};
}
export function createAdapter(provider:Provider,key:string,outer:AbortSignal,fetcher=fetch){
 const config=registry[provider];
 const cancel=new AbortController();
 const signal=AbortSignal.any([outer,cancel.signal,AbortSignal.timeout(120000)]);
 async function request(path:string,body?:unknown,anonymous=false){
  const deadline=body?signal:AbortSignal.any([signal,AbortSignal.timeout(12000)]);
  deadline.throwIfAborted();
  const response=await fetcher(config.base+path,{method:body?"POST":"GET",redirect:"error",cache:"no-store",signal:deadline,
   headers:{...(anonymous?{}:body&&provider==="gemini"?{Authorization:"Bearer "+key}:headers(provider,key)),...(body?{"Content-Type":"application/json"}:{})},
   body:body?JSON.stringify(body):undefined});
  if(anonymous){void response.body?.cancel().catch(()=>{});return response;}
  if(!response.ok){
   const error=await readBoundedJson(response,8192,deadline).catch(()=>null);
   const detail=object(object(error).error);
   throw normalizeError(response.status,detail.code??detail.type);
  }
  return response;
 }
 async function listModels(){
  const response=await request(config.models??"/models");
  const payload=await readBoundedJson(response,8388608,signal);
  const rows=Array.isArray(payload)?payload:object(payload).data??object(payload).models;
  if(!Array.isArray(rows))throw new PersonalError("UNVERIFIED");
  const models=new Map<string,Model>();
  for(const row of rows){
   const model=getModelCapabilities(provider,row);
   if(model&&!model.id.includes(key))models.set(model.id,model);
   if(models.size===200)break;
  }
  if(!models.size)throw new PersonalError("MODEL_NOT_AVAILABLE");
  return [...models.values()];
 }
 async function validateConnection(){
  if(config.verify){
   const proof=await request(config.verify);
   // Both gateways have public catalogs. Require a protected key metadata
   // envelope before discovery. Do not retain labels, usage or balances.
   const info=await readBoundedJson(proof,65536,signal).catch(()=>undefined);
   if(!info)signal.throwIfAborted();
   const data=object(object(info).data);
   if(object(info).error||typeof data.label!=="string"||
      (provider==="llmgateway"&&typeof data.usage!=="string"))throw new PersonalError("UNVERIFIED");
  }else{
   // Public catalogues do not prove possession of a working key.
   const probe=await request(config.models??"/models",undefined,true);
   if(![401,403].includes(probe.status)&&!(provider==="gemini"&&probe.status===400))throw new PersonalError("UNVERIFIED");
  }
  return listModels();
 }
 function dispatch(model:string,messages:Turn[],stream:boolean){
  const limit=provider==="openai"?{max_completion_tokens:1024}:{max_tokens:1024};
  const options=stream&&["openai","openrouter","groq","mistral","deepseek","xai","together","fireworks"].includes(provider)?{stream_options:{include_usage:true}}:{};
  return request(config.chat??"/chat/completions",{model,messages,stream,...limit,...options});
 }
 async function createCompletion(model:string,messages:Turn[]){
  return normalizeResponse(await readBoundedJson(await dispatch(model,messages,false),2097152,signal));
 }
 async function* createStreamingCompletion(model:string,messages:Turn[]){
  const res=await dispatch(model,messages,true);
  if(!res.body)throw new PersonalError("STREAM_INTERRUPTED");
  for await(const data of readSseData(res.body)){
   if(data==="[DONE]")return;
   let raw:unknown;
   try{raw=JSON.parse(data);}catch{throw new PersonalError("STREAM_INTERRUPTED");}
   const frame=normalizeResponse(raw);
   if(!frame.done||frame.text||frame.limited||Object.values(frame.usage).some(v=>v!==undefined))yield frame;
   if(frame.done)return;
  }
  throw new PersonalError("STREAM_INTERRUPTED");
 }
 return {validateConnection,listModels,createCompletion,createStreamingCompletion,normalizeUsage,normalizeResponse,estimateCost,getModelCapabilities,normalizeError,cancelRequest:()=>cancel.abort()};
}
