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
   if(data==="[DONE]"){state.receivedDone=true;continue;}
   if(observer.shouldStop())break;
   let parsed:any;try{parsed=JSON.parse(data);}catch{continue;}
   state.generation=observeGenerationIdentity(state.generation,parsed?.id);
   if(parsed?.usage)state.providerUsage=parsed.usage;
   if(parsed?.choices?.[0]?.finish_reason)state.finishReason=parsed.choices[0].finish_reason;
   if(parsed?.error)state.finishReason="error";
   const delta=parsed?.choices?.[0]?.delta;
   const reasoning=typeof delta?.reasoning==="string"?delta.reasoning:typeof delta?.reasoning_content==="string"?delta.reasoning_content:"";
   const content=typeof delta?.content==="string"?delta.content:"";
   if(reasoning)observer.onReasoning(reasoning);
   if(content){state.fullReply+=content;observer.onContent(content);}
  }
 }catch{state.finishReason="error";}
 return state;
}
