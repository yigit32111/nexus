import type {SupabaseClient} from "@supabase/supabase-js";

type ContextScope={
 userId:string;
 gemId:string;
 projectId:string|undefined|null;
 chatId:string|undefined|null;
 recallEnabled:boolean;
};

const readFailed=()=>({data:null,error:{message:"CHAT_CONTEXT_READ_FAILED"}});
const readTimedOut=()=>({data:null,error:{message:"CHAT_CONTEXT_DEADLINE"}});
type ContextQuery<T> = PromiseLike<T>;
/** Bound every read, including a transport that ignores cancellation. */
async function readContext<T>(read:(signal:AbortSignal)=>ContextQuery<T>|null,parent:AbortSignal|undefined,timeoutMs:number):Promise<T|ReturnType<typeof readFailed>|null>{
 if(parent?.aborted)return readTimedOut();
 let timer:ReturnType<typeof setTimeout>|undefined;
 const controller=new AbortController();
 let finish:()=>void=()=>{};
 const cancelled=new Promise<ReturnType<typeof readTimedOut>>(resolve=>{finish=()=>{controller.abort();resolve(readTimedOut());};});
 try{
  const query=read(controller.signal);
  if(!query)return null;
  if(parent?.aborted)return readTimedOut();
  parent?.addEventListener("abort",finish,{once:true});
  timer=setTimeout(finish,timeoutMs);
  const result=await Promise.race([Promise.resolve(query),cancelled]);
  return controller.signal.aborted?readTimedOut():result;
 }catch{return controller.signal.aborted?readTimedOut():readFailed();}
 finally{if(timer!==undefined)clearTimeout(timer);parent?.removeEventListener("abort",finish);}
}

/** Read only the verified account's selected context. Callers retain authorization and consent checks. */
export async function loadChatContext(client:SupabaseClient,scope:ContextScope,options:{signal?:AbortSignal;timeoutMs?:number}={}){
 const {userId,gemId,projectId,chatId,recallEnabled}=scope;
 const timeoutMs=options.timeoutMs??3000;
 if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>10000)throw Error("CHAT_CONTEXT_INVALID_DEADLINE");
 if(!userId)throw Error("CHAT_CONTEXT_ACCOUNT_REQUIRED");
 const loadHistory=(signal:AbortSignal)=>{
  if(!recallEnabled)return null;
  let query=client.from("nexus_chats").select("id,title,messages,project_id")
   .eq("user_id",userId).eq("archived",false).order("updated_at",{ascending:false}).limit(12);
  query=projectId?query.eq("project_id",projectId):query.is("project_id",null);
  if(chatId)query=query.neq("id",chatId);
  return query.abortSignal(signal);
 };
 const [docResult,projectResult,historyResult]=await Promise.all([
  readContext(signal=>gemId?client.from("nexus_gem_docs").select("id, file_name, content").eq("user_id",userId).eq("gem_id",gemId).limit(120).abortSignal(signal):null,options.signal,timeoutMs),
  readContext(signal=>projectId?client.from("nexus_projects").select("name,instructions,notes").eq("id",projectId).eq("user_id",userId).abortSignal(signal).maybeSingle():null,options.signal,timeoutMs),
  readContext(loadHistory,options.signal,timeoutMs)
 ]);
 return {docResult,projectResult,historyResult};
}
