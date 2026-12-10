import {observeGenerationIdentity,type GenerationIdentity} from "./provider-generation-id.ts";
import {readSseData} from "../core/sse-data.ts";
type ProviderStreamState={fullReply:string;providerUsage:any;finishReason:unknown;receivedDone:boolean;generation:GenerationIdentity};
type Observer={onContent:(text:string)=>void;onReasoning:(text:string)=>void;shouldStop:()=>boolean};
export function newProviderStreamState():ProviderStreamState{return {fullReply:"",providerUsage:undefined,finishReason:undefined,receivedDone:false,generation:{conflict:false}};}
/** Drain a provider stream independently of billing and response encoding.
 * The caller controls cancellation: paid streams must drain for settlement.
 */
export async function consumeProviderStream(body:ReadableStream<Uint8Array>,state:ProviderStreamState,observer:Observer){
 try{
  for await(const data of readSseData(body)){
   if(observer.shouldStop())break;
   if(data==="[DONE]"){state.receivedDone=true;break;}
   if(!data)continue;
   let parsed:any;try{parsed=JSON.parse(data);}catch{state.finishReason="error";continue;}
   if(!parsed||typeof parsed!=="object"||Array.isArray(parsed)){state.finishReason="error";continue;}
   state.generation=observeGenerationIdentity(state.generation,parsed.id);
   if(state.generation.conflict){
    // Usage cannot be attributed to this operation when generation identities disagree.
    // Keep the reservation pending and prevent a later frame from restoring the cost.
    state.providerUsage=undefined;
    state.finishReason="error";
   }else if(parsed.usage)state.providerUsage=parsed.usage;
   const reason=parsed?.choices?.[0]?.finish_reason;
   // An error or conflicting terminal reason must not become a successful completion.
   if(parsed.error)state.finishReason="error";
   else if(reason!=null&&state.finishReason!=="error"){
    if(typeof reason!=="string"||(state.finishReason!==undefined&&state.finishReason!==reason))state.finishReason="error";
    else if(reason)state.finishReason=reason;
   }
   const delta=parsed?.choices?.[0]?.delta;
   const reasoning=typeof delta?.reasoning==="string"?delta.reasoning:typeof delta?.reasoning_content==="string"?delta.reasoning_content:"";
   const content=typeof delta?.content==="string"?delta.content:"";
   if(reasoning)observer.onReasoning(reasoning);
   if(content){state.fullReply+=content;observer.onContent(content);}
  }
 }catch{state.finishReason="error";}
 return state;
}
