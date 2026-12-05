import type {SupabaseClient} from "@supabase/supabase-js";

type ContextScope={
 userId:string;
 gemId:string;
 projectId:string|undefined|null;
 chatId:string|undefined|null;
 recallEnabled:boolean;
};

/** Isolate transport failures without turning them into successful empty reads. */
async function readContext<T>(read:()=>PromiseLike<T>|null):Promise<T|{data:null;error:{message:string}}|null>{
 try{return await read();}
 catch{return {data:null,error:{message:"CHAT_CONTEXT_READ_FAILED"}};}
}

/** Read only the verified account's selected context. Callers retain authorization and consent checks. */
export async function loadChatContext(client:SupabaseClient,scope:ContextScope){
 const {userId,gemId,projectId,chatId,recallEnabled}=scope;
 if(!userId)throw Error("CHAT_CONTEXT_ACCOUNT_REQUIRED");
 const loadHistory=()=>{
  if(!recallEnabled)return null;
  let query=client.from("nexus_chats").select("id,title,messages,project_id")
   .eq("user_id",userId).eq("archived",false).order("updated_at",{ascending:false}).limit(12);
  query=projectId?query.eq("project_id",projectId):query.is("project_id",null);
  if(chatId)query=query.neq("id",chatId);
  return query;
 };
 const [docResult,projectResult,historyResult]=await Promise.all([
  readContext(()=>gemId?client.from("nexus_gem_docs").select("id, file_name, content").eq("user_id",userId).eq("gem_id",gemId).limit(120):null),
  readContext(()=>projectId?client.from("nexus_projects").select("name,instructions,notes").eq("id",projectId).eq("user_id",userId).maybeSingle():null),
  readContext(loadHistory)
 ]);
 return {docResult,projectResult,historyResult};
}
