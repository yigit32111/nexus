import {needsWork} from "../../../../lib/core/work-access";
import {hasWorkAccess,workRequired} from "../../../../lib/billing/work-access";
import {hasVisibleReply} from "../../../../lib/chat/message-content";
import {CHAT_ACCOUNT_HEADER,createTurnRegistry,matchesChatOwner} from "../../../../lib/chat/turn-ownership";
import {turnOutput,turnDeadline,withJobDeadline} from "../../../../lib/chat/job-limits";
import {after,NextRequest} from "next/server";
import {createClient} from "../../../../utils/supabase/server";
import {createAdminClient} from "../../../../utils/supabase/admin";
import {accountJson} from "../../../../lib/core/account-http";
import {readJsonLimited} from "../../../../lib/core/request-guard";
import {safeMessageList} from "../../../../lib/nexus-utils";
import {wireChatMessages,streamMessagePatch} from "../../../../lib/chat/stream-message-state";
import {consumeChatResponse,newChatResponseState,AutoUnavailableError,chatFailureText} from "../../../../lib/chat/response-transport";
import {CHAT_CLOUD_FIELDS} from "../../../../lib/chat/cloud-history";
import {decodeTurn,validTurnId,validTurnChatId,validTurnVersion,type ChatTurn,type TurnStatus} from "../../../../lib/chat/resumable-turn";
import type {Message} from "../../../../types/nexus";
import {POST as chatPost} from "../route";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=620;
const fields="id,chat_id,status,expires_at";
const controllers=createTurnRegistry();
const wrongAccount=()=>accountJson({error:"Oturum değişti. Sayfayı yenile.",code:"account_changed"},409);
async function account(){const db=await createClient();const {data:{user},error}=await db.auth.getUser();return error||!user?null:user.id;}
function failureMessage(id:string,text:string,status:"interrupted"|"stopped"="interrupted"):Partial<Message>{
 return {id,role:"assistant",serverTurnId:id,content:text,completionStatus:status};
}
async function checkpoint(uid:string,id:string,status:TurnStatus,message:Partial<Message>){
 const {data,error}=await createAdminClient().rpc("nexus_checkpoint_chat_turn",{p_user:uid,p_id:id,p_status:status,p_message:{...message,id,role:"assistant",serverTurnId:id}}).abortSignal(AbortSignal.timeout(8000));
 if(error)throw Error("checkpoint-failed");return data===true;
}
async function snapshot(uid:string,since?:string){
 const db=createAdminClient();
 const {data,error}=await db.from("nexus_chat_turns").select(fields).eq("user_id",uid).abortSignal(AbortSignal.timeout(5000)).maybeSingle();
 if(error)throw Error("turn-store");
 let job=decodeTurn(data);if(data&&!job)throw Error("invalid-turn");
 if(!job)return {job:null,chat:null};
 if(job.status==="running"&&Date.parse(job.expires_at)<=Date.now()){
  // The RPC merges the status into the row under lock. Copying content from
  // an earlier SELECT could overwrite a checkpoint still arriving in flight.
  if(await checkpoint(uid,job.id,"interrupted",{completionStatus:"interrupted"}))controllers.stop(uid,job.id);
  const latest=await db.from("nexus_chat_turns").select(fields).eq("user_id",uid).abortSignal(AbortSignal.timeout(5000)).maybeSingle();
  if(latest.error)throw Error("turn-store");job=decodeTurn(latest.data);if(!job)return {job:null,chat:null};
 }
 // Filter unchanged running snapshots in PostgreSQL instead of transferring
 // the entire history to the web server and then discarding it.
 const conditional=job.status==="running"&&validTurnVersion(since);
 let query=db.from("nexus_chats").select(CHAT_CLOUD_FIELDS).eq("user_id",uid).eq("id",job.chat_id);
 if(conditional)query=query.neq("updated_at",since);
 const chat=await query.abortSignal(AbortSignal.timeout(5000)).maybeSingle();
 if(chat.error)throw Error("chat-store");
 // A concurrent chat deletion also cascades to its turn; the next poll observes
 // that missing job. Terminal and initial snapshots always read the full row.
 if(!chat.data)return conditional?{job,chat:null}:{job:null,chat:null};
 return {job,chat:chat.data};
}
async function execute(uid:string,id:string,body:Record<string,unknown>){
 const lease=controllers.acquire(uid,id);
 if(!lease)return;
 const {controller}=lease;

 const state=newChatResponseState();let lastWrite=0,notice="",writing:Promise<boolean>|null=null,valid=true;
 const patch=(final=false):Partial<Message>=>({...streamMessagePatch(state,final),...(final&&notice?{turnNotice:notice}:{}),...turnOutput(state.content,state.reasoning,final),id,role:"assistant",serverTurnId:id});
 let signal:AbortSignal=controller.signal;
 const queue=()=>{
  if(!valid||writing||signal.aborted||Date.now()-lastWrite<1500)return;
  lastWrite=Date.now();const message=patch();
  writing=checkpoint(uid,id,"running",message).then(ok=>{if(!ok){valid=false;controller.abort();}return ok;}).catch(()=>false).finally(()=>{writing=null;});
 };
 try{
  if(await account()!==uid)throw Error("Oturum doğrulanamadı.");
  const {data:owned,error:ownershipError}=await createAdminClient().from("nexus_chat_turns").select(fields).eq("user_id",uid).eq("id",id).eq("status","running").gt("expires_at",new Date().toISOString()).abortSignal(AbortSignal.timeout(5000)).maybeSingle();
  if(ownershipError)throw Error("turn-store");
  const active=decodeTurn(owned);if(!active)return;
  const now=Date.now(),deadline=turnDeadline(active.expires_at,now);
  if(deadline<=now)throw Error("Yanıt için yeterli süre kalmadı.");
  signal=AbortSignal.any([controller.signal,AbortSignal.timeout(deadline-now)]);
  const response=await chatPost(withJobDeadline(new NextRequest("http://localhost/api/chat",{method:"POST",headers:{"Content-Type":"application/json",[CHAT_ACCOUNT_HEADER]:uid},signal,body:JSON.stringify(body)}),deadline));
  if(response.status===204&&response.headers.get("X-Nexus-Tool-Intent")==="image"&&response.headers.get("X-Nexus-Tool-Dispatch")==="client_image"){
   await checkpoint(uid,id,"image",{content:"Görsel oluşturmak için isteği Çalışma modunda yeniden gönder.",completionStatus:"interrupted"});return;
  }
  await consumeChatResponse(response,state,{onUpdate:queue,onNotice:text=>{notice=text;},onUsage:()=>{}});
  if(writing)await writing;
  if(!valid)return;
  const final=patch(true);if(!hasVisibleReply(state.content)){final.content="Yanıt alınamadı. Tekrar denemeyi seçebilirsin.";final.completionStatus="interrupted";}
  await checkpoint(uid,id,final.completionStatus==="complete"?"completed":"interrupted",final);
 }catch(e){
  if(writing)await writing;
  if(!valid)return;
  const msg=chatFailureText(e);
  const final=hasVisibleReply(state.content)?{...patch(true),completionStatus:"interrupted" as const}:failureMessage(id,controller.signal.aborted?"Yanıt durduruldu.":msg);
  try{await checkpoint(uid,id,controller.signal.aborted?"cancelled":"failed",{...final,...(e instanceof AutoUnavailableError?{turnNotice:"Auto modeli şu anda yanıt veremedi. Modeli değiştirip yeniden deneyebilirsin."}:{})});}catch{console.error("NEXUS CHAT TURN CHECKPOINT FAILED");}
 }finally{lease.release();}
}
export async function GET(req:NextRequest){
 try{const uid=await account();if(!uid)return accountJson({error:"Giriş gerekli."},401);
  if(!matchesChatOwner(uid,req.headers))return wrongAccount();
  const since=req.nextUrl.searchParams.get("since");return accountJson(await snapshot(uid,validTurnVersion(since)?since:undefined));}
 catch{return accountJson({error:"Yanıt deposuna ulaşılamadı."},503);}
}
export async function POST(req:NextRequest){
 try{
  const uid=await account();if(!uid)return accountJson({error:"Giriş gerekli."},401);
  if(!matchesChatOwner(uid,req.headers))return wrongAccount();
  const parsed=await readJsonLimited(req,9*1024*1024,30000);if(!parsed.ok)return accountJson({error:parsed.error},parsed.status);
  const value=parsed.value;
  if(value.action==="cancel"){
   if(!validTurnId(value.id))return accountJson({error:"Geçersiz işlem."},400);
   // The RPC is conditional on owner, job ID and running status. No
   // preliminary history read can race the writer or replace its content.
   if(await checkpoint(uid,value.id,"cancelled",{completionStatus:"stopped"}))controllers.stop(uid,value.id);
   const current=await snapshot(uid);
   if(current.job?.id!==value.id)return accountJson({...current,error:"Görev artık etkin değil."},409);
   return accountJson(current);
  }
  const {id,chat,request,expected}=value;
  if(!validTurnId(id)||!chat||!validTurnChatId(chat.id)||typeof chat.title!=="string"||chat.title.length>100||!Array.isArray(chat.messages)||!request||typeof request!=="object"||Array.isArray(request)||request.preferences?.liveVoice===true||request.comparison===true||request.attachments?.length||request.chatId!==chat.id||(expected!==undefined&&expected!==null&&(typeof expected!=="string"||!Number.isFinite(Date.parse(expected))))||(chat.projectId!==undefined&&chat.projectId!==null&&!validTurnId(chat.projectId)))return accountJson({error:"Geçersiz metin görevi."},400);
  if(!matchesChatOwner(uid,req.headers,request.preferences))return wrongAccount();
  if((needsWork(request)||chat.projectId||chat.area==="work"||chat.messages[0]?.workspaceArea==="work")&&!await hasWorkAccess(uid))return workRequired();
  // Bound allocation independently of bytes, without switching to a non-resumable transport.
  if(chat.messages.length>20000)return accountJson({error:"Sohbet çok uzun. Geçmişin korunuyor, yeni bir sohbet aç."},413);
  const messages=safeMessageList(chat.messages);
  if(messages.length!==chat.messages.length)return accountJson({error:"Geçersiz sohbet kaydı."},400);
  const tail=messages.at(-1),user=messages.at(-2);
  if(tail?.id!==id||tail.role!=="assistant"||tail.content!==""||user?.role!=="user"||!user.content.trim()||messages.filter(m=>m.id===id).length!==1)return accountJson({error:"Geçersiz sohbet sırası."},400);
  messages[messages.length-1]={...tail,serverTurnId:id,pendingTurn:true};
  const previous=await snapshot(uid);
  if(previous.job?.id===id)return accountJson(previous);
  if(previous.job?.status==="running")return accountJson({...previous,error:"Başka bir yanıt oluşturuluyor."},409);
  const {data,error}=await createAdminClient().rpc("nexus_begin_chat_turn",{p_user:uid,p_id:id,p_chat:chat.id,p_expected:expected??null,p_new:expected===undefined,p_title:chat.title,p_messages:messages,p_project:chat.projectId??null,p_pinned:chat.pinned===true,p_archived:chat.archived===true}).abortSignal(AbortSignal.timeout(12000));
  if(error)throw Error("begin-failed");
  if(data==="too_large")return accountJson({error:"Sohbet 8 MiB sınırını aştı. Geçmişin korunuyor, yeni bir sohbet aç."},413);
  if(data==="invalid")return accountJson({error:"Geçersiz sohbet kaydı."},400);
  if(data==="existing")return accountJson(await snapshot(uid));
  if(data!=="started")return accountJson({...await snapshot(uid),error:"Sohbet değişti veya başka bir yanıt çalışıyor. Yeniden göndermeden önce geçmişi kontrol et.",code:"turn_conflict"},409);
  const body={...request,chatId:chat.id,projectId:chat.projectId??undefined,attachments:[],messages:wireChatMessages(messages.slice(0,-1)),stream:true};
  after(()=>execute(uid,id,body));
  return accountJson(await snapshot(uid),202);
 }catch{return accountJson({error:"Yanıt başlatılamadı. Durumu kontrol etmeden tekrar gönderme."},503);}
}
