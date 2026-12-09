/** Validate inexpensive routing identifiers before any planner reservation or provider call. */
const MODEL_RE=/^[a-zA-Z0-9._/-]+(?::[a-zA-Z0-9._-]+)?$/;
const PROJECT_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Result={ok:true;projectId:string|null;chatId:string;model:string}|{ok:false;error:string};
export function parseChatTarget(body:{projectId?:unknown;chatId?:unknown;model?:unknown}):Result{
 const projectId=typeof body.projectId==="string"&&PROJECT_RE.test(body.projectId)?body.projectId:null;
 if(body.projectId&&!projectId)return {ok:false,error:"Geçersiz proje kimliği."};
 const requestedModel=typeof body.model==="string"?body.model.trim():"";
 if(requestedModel&&(requestedModel.length>180||!MODEL_RE.test(requestedModel)))return {ok:false,error:"Model kimliği geçersiz."};
 return {ok:true,projectId,chatId:typeof body.chatId==="string"?body.chatId.slice(0,180):"",model:requestedModel||"auto"};
}
