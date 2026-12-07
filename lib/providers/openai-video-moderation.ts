import {VIDEO_SAFETY_POLICY,type VideoModerator} from "./video-safety.ts";
const endpoint="https://api.openai.com/v1/moderations";
const model="omni-moderation-latest";
const required=["harassment","harassment/threatening","hate","hate/threatening","illicit","illicit/violent","self-harm","self-harm/intent","self-harm/instructions","sexual","sexual/minors","violence","violence/graphic"] as const;
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
export function parseOpenAIPromptModeration(raw:unknown):"pass"|"block"|"unavailable"{
 if(!obj(raw)||typeof raw.model!=="string"||!/^omni-moderation-(?:latest|\d{4}-\d{2}-\d{2})$/.test(raw.model)||!Array.isArray(raw.results)||raw.results.length!==1)return "unavailable";
 const row=raw.results[0];
 if(!obj(row)||typeof row.flagged!=="boolean")return "unavailable";
 if(row.flagged)return "block";
 if(!obj(row.categories)||!obj(row.category_scores)||!obj(row.category_applied_input_types))return "unavailable";
 if(Object.values(row.categories).some(x=>x===true))return "block";
 const cats=row.categories,scores=row.category_scores,types=row.category_applied_input_types;
 for(const name of required){
  const score=scores[name],inputTypes=types[name];
  if(cats[name]!==false||typeof score!=="number"||!Number.isFinite(score)||score<0||score>1||!Array.isArray(inputTypes)||!inputTypes.includes("text"))return "unavailable";
 }
 return "pass";
}
async function readBounded(response:Response,signal:AbortSignal){
 if(response.status!==200||response.redirected||signal.aborted||!response.body||response.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json"){
  void response.body?.cancel().catch(()=>{});return null;
 }
 const limit=32768,length=response.headers.get("content-length");
 if(length!==null&&(!/^\d+$/.test(length)||Number(length)>limit)){void response.body.cancel().catch(()=>{});return null;}
 const reader=response.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});
 const cancel=()=>{void reader.cancel().catch(()=>{});};
 signal.addEventListener("abort",cancel,{once:true});
 let bytes=0,raw="",done=false;
 try{
  while(!signal.aborted){const chunk=await reader.read();if(signal.aborted)return null;if(chunk.done){done=true;break;}bytes+=chunk.value.byteLength;if(bytes>limit)return null;raw+=decoder.decode(chunk.value,{stream:true});}
  return done&&!signal.aborted?JSON.parse(raw+decoder.decode()):null;
 }catch{return null;}
 finally{signal.removeEventListener("abort",cancel);if(!done)cancel();reader.releaseLock();}
}
/** Partial text classifier, NOT a complete video policy or an approval to generate.
 * Uses an explicitly configured server credential only. No media is sent to this endpoint. */
export function createOpenAIPromptClassifier(key:string|undefined,send:typeof fetch=fetch){
 return async(input:string,parent:AbortSignal):Promise<"pass"|"block"|"unavailable">=>{
  if(!key||key.length>1024||/[\s\x00-\x1f\x7f]/.test(key)||typeof input!=="string"||!input.trim()||input.length>2000||parent.aborted)return "unavailable";
  const signal=AbortSignal.any([parent,AbortSignal.timeout(4000)]);
  try{
   const response=await send(endpoint,{method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({model,input}),cache:"no-store",redirect:"error",signal});
   return parseOpenAIPromptModeration(await readBounded(response,signal));
  }catch{return "unavailable";}
 };
}
/** Only compose with a separately vetted, complete, age-appropriate policy adapter.
 * The partial classifier never emits an allow verdict on its own. */
export function combineVideoModeration(classify:ReturnType<typeof createOpenAIPromptClassifier>,complete:VideoModerator|null):VideoModerator|null{
 if(!complete)return null;
 return {
  async prompt(input,signal){
   const result=await classify(input.prompt,signal);
   if(result==="block")return {policy:VIDEO_SAFETY_POLICY,coverage:"prompt",complete:true,decision:"block"};
   if(result!=="pass"||signal.aborted)return null;
   return complete.prompt(input,signal);
  },
  async media(bytes,signal){return signal.aborted?null:complete.media(bytes,signal);}
 };
}

const imageCategories=["sexual","self-harm","self-harm/intent","self-harm/instructions","violence","violence/graphic"] as const;
/** Image-only signal. Unsupported categories cannot be treated as cleared. */
export function parseOpenAIImageModeration(raw:unknown):"partial_pass"|"block"|"unavailable"{
 if(!obj(raw)||typeof raw.model!=="string"||!/^omni-moderation-(?:latest|\d{4}-\d{2}-\d{2})$/.test(raw.model)||!Array.isArray(raw.results)||raw.results.length!==1)return "unavailable";
 const row=raw.results[0];
 if(!obj(row)||typeof row.flagged!=="boolean")return "unavailable";
 if(row.flagged)return "block";
 if(!obj(row.categories)||!obj(row.category_scores)||!obj(row.category_applied_input_types))return "unavailable";
 if(Object.values(row.categories).some(x=>x===true))return "block";
 for(const name of imageCategories){
  const score=row.category_scores[name],types=row.category_applied_input_types[name];
  if(row.categories[name]!==false||typeof score!=="number"||!Number.isFinite(score)||score<0||score>1||!Array.isArray(types)||!types.includes("image"))return "unavailable";
 }
 return "partial_pass";
}
const pngSignature=[137,80,78,71,13,10,26,10];
/** Only call with server-decoded PNG bytes and a trusted credential. No URLs, user-supplied endpoint or approval. */
export function createOpenAIImageClassifier(key:string|undefined,send:typeof fetch=fetch){
 return async(bytes:Uint8Array,parent:AbortSignal):Promise<"partial_pass"|"block"|"unavailable">=>{
  if(!key||key.length>1024||/[\s\x00-\x1f\x7f]/.test(key)||!(bytes instanceof Uint8Array)||bytes.length<33||bytes.length>2*1024*1024||!pngSignature.every((n,i)=>bytes[i]===n)||parent.aborted)return "unavailable";
  const signal=AbortSignal.any([parent,AbortSignal.timeout(4000)]);
  try{
   const input=[{type:"image_url",image_url:{url:"data:image/png;base64,"+Buffer.from(bytes).toString("base64")}}];
   const response=await send(endpoint,{method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({model,input}),cache:"no-store",redirect:"error",signal});
   const result=parseOpenAIImageModeration(await readBounded(response,signal));
   return signal.aborted?"unavailable":result;
  }catch{return "unavailable";}
 };
}
