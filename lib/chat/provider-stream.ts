import {observeGenerationIdentity,type GenerationIdentity} from "./provider-generation-id.ts";
import {readSseData} from "../core/sse-data.ts";
type ProviderUsage=Record<string,unknown>&{prompt_tokens?:unknown;completion_tokens?:unknown};
type ProviderStreamState={fullReply:string;providerUsage:ProviderUsage|undefined;finishReason:unknown;receivedDone:boolean;generation:GenerationIdentity};
const record=(value:unknown):value is Record<string,unknown>=>value!==null&&typeof value==="object"&&!Array.isArray(value);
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
   let parsed:unknown;try{parsed=JSON.parse(data);}catch{state.finishReason="error";continue;}
   if(!record(parsed)){state.finishReason="error";continue;}
   state.generation=observeGenerationIdentity(state.generation,parsed.id);
   if(state.generation.conflict){
    // Usage cannot be attributed to this operation when generation identities disagree.
    // Keep the reservation pending and prevent a later frame from restoring the cost.
    state.providerUsage=undefined;
    state.finishReason="error";
   }else if(record(parsed.usage))state.providerUsage=parsed.usage;
   const choice=Array.isArray(parsed.choices)?parsed.choices[0]:undefined;
   if((parsed.choices!=null&&!Array.isArray(parsed.choices))||(choice!==undefined&&!record(choice))){
    state.finishReason="error";continue;
   }
   const reason=choice?.finish_reason;
   // An error or conflicting terminal reason must not become a successful completion.
   if(parsed.error)state.finishReason="error";
   else if(reason!=null&&state.finishReason!=="error"){
    if(typeof reason!=="string"||(state.finishReason!==undefined&&state.finishReason!==reason))state.finishReason="error";
    else if(reason)state.finishReason=reason;
   }
   const delta:unknown=choice?.delta;
   if(delta==null)continue;
   if(!record(delta)||(delta.content!=null&&typeof delta.content!=="string")){
    state.finishReason="error";continue;
   }
   const reasoning=typeof delta?.reasoning==="string"?delta.reasoning:typeof delta?.reasoning_content==="string"?delta.reasoning_content:"";
   const content=typeof delta?.content==="string"?delta.content:"";
   if(reasoning)observer.onReasoning(reasoning);
   if(content){state.fullReply+=content;observer.onContent(content);}
  }
 }catch{state.finishReason="error";}
 return state;
}
