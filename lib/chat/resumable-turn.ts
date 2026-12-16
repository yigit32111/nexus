import type {CloudChat} from "./cloud-history";
import type {Chat,Message} from "../../types/nexus";
export type TurnStatus="running"|"completed"|"failed"|"cancelled"|"interrupted"|"image";
export type ChatTurn={id:string;chat_id:string;status:TurnStatus;expires_at:string};
export type TurnSnapshot={job:ChatTurn|null;chat:CloudChat|null;error?:string;code?:string};
const statuses=new Set<TurnStatus>(["running","completed","failed","cancelled","interrupted","image"]);
export const validTurnId=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
export const validTurnChatId=(v:unknown):v is string=>typeof v==="string"&&/^[a-zA-Z0-9_-]{1,100}$/.test(v);
export function decodeTurn(value:unknown):ChatTurn|null{
 if(!value||typeof value!=="object")return null;const x=value as Record<string,unknown>;
 if(!validTurnId(x.id)||!validTurnChatId(x.chat_id)||!statuses.has(x.status as TurnStatus)||typeof x.expires_at!=="string"||!Number.isFinite(Date.parse(x.expires_at)))return null;
 return {id:x.id,chat_id:x.chat_id,status:x.status as TurnStatus,expires_at:x.expires_at};
}
export function decodeTurnSnapshot(value:unknown,account:string):TurnSnapshot{
 if(!value||typeof value!=="object")throw Error("Geçersiz görev durumu.");
 const x=value as Record<string,unknown>,job=x.job===null?null:decodeTurn(x.job);
 if(x.job!==null&&!job)throw Error("Geçersiz görev durumu.");
 let chat:CloudChat|null=null;
 if(x.chat!==null){
  const c=x.chat as CloudChat;
  if(!job||!c||c.id!==job.chat_id||c.user_id!==account||!Array.isArray(c.messages)||typeof c.updated_at!=="string"||!Number.isFinite(Date.parse(c.updated_at)))throw Error("Geçersiz sohbet durumu.");
  chat=c;
 }
 return {job,chat,error:typeof x.error==="string"?x.error:undefined,code:typeof x.code==="string"?x.code:undefined};
}
// Keep PostgreSQL fractional precision and offset intact, rather than round-tripping through Date.
export function validTurnVersion(value:unknown):value is string{
 return typeof value==="string"&&value.length<=40&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)&&Number.isFinite(Date.parse(value));
}
export function turnPollDelay(accepted:boolean,unchanged:number){
 return !accepted?800:unchanged<2?1500:unchanged<5?2500:3500;
}
export async function fetchTurn(account:string,signal:AbortSignal,since?:string){
 const url="/api/chat/turns"+(since?"?since="+encodeURIComponent(since):"");
 const r=await fetch(url,{cache:"no-store",signal:AbortSignal.any([signal,AbortSignal.timeout(12000)])});
 if(!r.ok)throw Error("Yanıt durumu alınamadı.");
 return decodeTurnSnapshot(await r.json(),account);
}
export function pauseTurnPoll(signal:AbortSignal,ms=1500):Promise<void>{
 return new Promise((resolve,reject)=>{
  if(signal.aborted){reject(signal.reason);return;}
  const timer=setTimeout(()=>{signal.removeEventListener("abort",abort);resolve();},ms);
  function abort(){clearTimeout(timer);reject(signal.reason);}
  signal.addEventListener("abort",abort,{once:true});
 });
}

/** Do not let a pre-reload browser draft overwrite a server-owned reply. */
export function cloudSupersedesTurnDraft(cloud:Chat,draft:Chat){
 const last=cloud.messages.at(-1),local=draft.messages.at(-1);
 if(!last?.serverTurnId||last.id!==last.serverTurnId||!local)return false;
 if(local.serverTurnId===last.serverTurnId&&local.id===last.id&&local.pendingTurn===true)return true;
 // Older drafts that are strict prefixes of the accepted conversation are superseded.
 return cloud.cloudVersion!==draft.cloudVersion&&draft.messages.length<cloud.messages.length&&draft.messages.every((m,i)=>m.id===cloud.messages[i]?.id&&m.content===cloud.messages[i]?.content);
}
export function turnMessage(snapshot:TurnSnapshot):Message|undefined{
 if(!snapshot.job||!snapshot.chat||!Array.isArray(snapshot.chat.messages))return undefined;
 return snapshot.chat.messages.find(m=>m?.id===snapshot.job?.id&&m?.serverTurnId===snapshot.job?.id) as Message|undefined;
}

/** Read-only reconnect loop. No POST or provider retry is allowed here. */
export async function followChatTurn(args:{account:string;id:string;signal:AbortSignal;initial?:TurnSnapshot;observe:(snapshot:TurnSnapshot)=>void;onConnectionLost:()=>void}){
 let current=args.initial,lastChat:CloudChat|null=null,accepted=false,unchanged=0;
 const claimDeadline=Date.now()+25000;
 while(!args.signal.aborted){
  if(current?.job?.id===args.id){
   accepted=true;
   if(current.chat){lastChat=current.chat;unchanged=0;}else unchanged++;
   args.observe(current);
   if(current.job.status!=="running")return {...current,chat:current.chat??lastChat};
  }else if(current){
   if(accepted)throw Error("Görev artık etkin değil. Sohbet geçmişini kontrol et.");
   if(Date.now()>=claimDeadline)throw Error("İsteğin sunucu kaydı doğrulanamadı. Otomatik olarak tekrar gönderilmedi.");
  }
  await pauseTurnPoll(args.signal,turnPollDelay(accepted,unchanged));
  try{current=await fetchTurn(args.account,args.signal,lastChat?.updated_at??undefined);}
  catch(e){if(args.signal.aborted)throw e;args.onConnectionLost();current=undefined;unchanged=0;await pauseTurnPoll(args.signal,2500);}
 }
 throw args.signal.reason??Error("Bağlantı kapandı.");
}
