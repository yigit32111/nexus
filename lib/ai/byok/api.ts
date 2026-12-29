import "server-only";
import {createClient} from "../../../utils/supabase/server";
import {accountJson} from "../../core/account-http";
import {FixedWindowRateGate} from "../../core/fixed-window-rate-gate";
import {readJsonLimited} from "../../core/request-guard";
import {CHAT_ACCOUNT_HEADER} from "../../chat/turn-ownership";
import {isCoreOwnerId} from "../../core/permissions";
import {validSpecialOrigin} from "../../providers/special-origin";
import {createAdapter} from "../providers/adapter";
import {failure,isProvider,messages,PersonalError,providers,uuid,type Provider,type ByokFlags} from "../types";
import {allowed,audit,catalog,connections,database,flagsOf,readCredential,safeRow,type Db} from "./store";
import {credential,parseBudget} from "./policy";
import {seal} from "./vault";

const gate=new FixedWindowRateGate(60);
const validations=new FixedWindowRateGate(8);
const invalid=()=>new PersonalError("UNVERIFIED");
function check(error:unknown){if(error)throw invalid();}
function policy(value:unknown):ByokFlags{
 if(!value||typeof value!=="object")throw invalid();
 const {enabled,accepting,disabled}=value as ByokFlags;
 if(typeof enabled!=="boolean"||typeof accepting!=="boolean"||!Array.isArray(disabled)||
    disabled.length>providers.length||!disabled.every(isProvider)||new Set(disabled).size!==disabled.length)throw invalid();
 return {enabled,accepting,disabled};
}
function range(url:URL){
 const now=new Date();
 const start=url.searchParams.get("from")??now.toISOString().slice(0,7)+"-01";
 const end=url.searchParams.get("to")??now.toISOString().slice(0,10);
 const until=Date.parse(end)+86400000;
 if(![start,end].every(d=>/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d)))||until<=Date.parse(start)||until-Date.parse(start)>93*86400000)throw invalid();
 return {p_since:new Date(start).toISOString(),p_until:new Date(until).toISOString()};
}
export async function handleByok(req:Request,ctx:{params:Promise<{path:string[]}>}){
 const {data:{user},error}=await (await createClient()).auth.getUser().catch(()=>({data:{user:null},error:true}));
 if(error||!user||user.is_anonymous)return accountJson({},401);
 const uid=user.id;
 if(req.headers.get(CHAT_ACCOUNT_HEADER)!==uid)return accountJson({code:"ACCOUNT_MISMATCH"},409);
 if(!gate.allow(uid))return accountJson({code:"RATE_LIMIT_EXCEEDED"},429);
 const method=req.method;
 if(method!=="GET"&&!validSpecialOrigin(req,{NEXT_PUBLIC_APP_URL:process.env.NEXT_PUBLIC_APP_URL,RENDER_EXTERNAL_URL:process.env.RENDER_EXTERNAL_URL}))return accountJson({},403);
 const {path}=await ctx.params;
 const [resource,id,op]=path;
 if(!["providers","connections","models","usage","budget","preferences","admin"].includes(resource)||path.length>3||
   (id&&(!uuid(id)||resource!=="connections"))||(op&&!["rotate","test","refresh"].includes(op)))return accountJson({},404);
 const admin=resource==="admin";
 if(admin&&!isCoreOwnerId(uid))return accountJson({},403);
 let db:Db|undefined,provider:Provider|undefined,revision:string|undefined;
 if(method==="POST"&&resource==="connections"&&(!id||op==="rotate")&&process.env.NODE_ENV==="production"){
  const origin=new URL(req.headers.get("origin")!);
  if(origin.protocol!=="https:"&&!["127.0.0.1","localhost","[::1]"].includes(origin.hostname))return accountJson({},403);
 }
 const action=resource==="connections"&&method==="POST"&&!id?"connect":method+" "+resource+(op?" "+op:"");
 try{
  const parsed=["POST","PATCH","PUT"].includes(method)?await readJsonLimited(req,4096,5000):null;
  if(parsed&&!parsed.ok)return accountJson({},parsed.status);
  const body:Record<string,unknown>=parsed?.value??{};
  db=database();
  const databaseClient=db;
  const ok=async(payload:object={})=>{
   await audit(databaseClient,uid,action,true,provider);
   return accountJson({...payload,accountId:uid});
  };
  if(id&&!op&&method==="DELETE"){
   const result=await db.from("nexus_provider_connections").delete().eq("user_id",uid).eq("id",id).select("id").single();
   check(result.error);
   return ok();
  }
  if(admin&&method==="PUT"){
   if(!body.expected)return accountJson({code:"POLICY_CHANGED"},409);
   const {enabled,accepting,disabled}=policy(body);
   const result=await db.rpc("nexus_admin_set_byok",{
    p_actor:uid,p_expected:policy(body.expected),p_enabled:enabled,p_accepting:accepting,p_disabled:disabled,
   });
   // The RPC records a single audit event, including conflicts.
   if(result.error||typeof result.data!=="boolean")return accountJson({code:"UNVERIFIED"},503);
   return result.data?accountJson({accountId:uid}):accountJson({code:"POLICY_CHANGED"},409);
  }
  const flags=await flagsOf(db);
  const enabled=allowed(flags);
  if((admin||resource==="usage")&&method==="GET"){
   const result=await db.rpc("nexus_byok_summary",{p_user:admin?null:uid,...range(new URL(req.url))});
   check(result.error);
   return ok({summary:result.data,...(admin?{flags,permitted:allowed({enabled:true,accepting:true,disabled:[]})}:{})});
  }
  if(resource==="providers"&&method==="GET")return ok({providers,enabled,accepting:flags.accepting});
  const rows=await connections(db,uid);
  const models=catalog(rows,enabled);
  // Resolve only against this account's enabled, verified catalog.
  const defaultModel=async()=>{
   if(!models.length)return "auto";
   const result=await databaseClient.from("nexus_provider_preferences").select("model").eq("user_id",uid).maybeSingle();
   check(result.error);
   return models.find(m=>m.id===result.data?.model)?.id??"auto";
  };
  if(resource==="models"&&method==="GET")return ok({models,defaultModel:await defaultModel()});
  if(resource==="preferences"){
   if(method==="PUT"){
    if(body.model!=="auto"&&!models.some(m=>m.id===body.model))throw invalid();
    check((await db.from("nexus_provider_preferences").upsert({user_id:uid,model:body.model})).error);
    return ok();
   }
   if(method==="GET")return ok({model:await defaultModel()});
  }
  if(method==="GET"&&!id&&(resource==="connections"||resource==="budget"))return ok({connections:rows.map(safeRow),...(resource==="connections"?{defaultModel:await defaultModel()}:{}),enabled,accepting:flags.accepting});
  const row=rows.find(c=>c.id===(id??body.connection));
  if(resource==="budget"&&method==="PUT"&&row){
   check((await db.from("nexus_provider_connections").update({budget:parseBudget(body.budget)}).eq("id",row.id).eq("user_id",uid).select("id").single()).error);
   return ok();
  }
  if(resource!=="connections")return accountJson({},405);
  if(id&&!row)throw invalid();
  revision=row?.revision;
  if(id&&row&&method==="PATCH"&&!op&&typeof body.enabled==="boolean"){
   check((await db.from("nexus_provider_connections").update({enabled:body.enabled,revision:crypto.randomUUID()}).eq("id",id).eq("user_id",uid).eq("revision",row.revision).select("id").single()).error);
   return ok();
  }
  if(method!=="POST"||Boolean(id)!==Boolean(op)||!id&&body.connection!==undefined)return accountJson({},405);
  provider=row?.provider??(isProvider(body.provider)?body.provider:undefined);
  if(!provider||!enabled.includes(provider)||!id&&!flags.accepting||row&&!row.enabled)throw new PersonalError("CONNECTION_DISABLED");
  if(!validations.allow(uid))throw new PersonalError("RATE_LIMIT_EXCEEDED");
  const key=row&&op!=="rotate"?await readCredential(db,row):credential(body.key);
  const label=typeof body.label==="string"?body.label.trim():row?.label??provider;
  if(!label||label.length>60||/[\x00-\x1f]/.test(label)||label.includes(key))throw invalid();
  const binding={id:id??crypto.randomUUID(),user_id:uid,provider};
  const adapter=createAdapter(provider,key,req.signal);
  const discovered=await adapter.validateConnection();
  req.signal.throwIfAborted();
  const max=Number(process.env.NEXUS_BYOK_MAX_CONNECTIONS??12);
  const result=await db.rpc("nexus_byok_connect",{p_user:uid,p_id:binding.id,p_provider:provider,p_label:label,
   p_last:key.slice(-4),p_envelope:seal(binding,key,process.env),p_models:discovered,
   p_max:Number.isInteger(max)&&max>=0?Math.min(12,max):0,p_revision:row?.revision??null});
  if(result.error||result.data!==true)throw invalid();
  return ok({id:binding.id,count:discovered.length});
 }catch(e){
  const code=failure(e);
  if(db){
   if(id&&revision&&["test","refresh"].includes(op)&&["INVALID_API_KEY","REVOKED_API_KEY"].includes(code)){
    await db.from("nexus_provider_connections").update({status:code}).eq("user_id",uid).eq("id",id).eq("revision",revision);
   }
   await audit(db,uid,action,false,provider);
  }
  return accountJson({code,error:messages[code][req.headers.get("accept-language")==="en"?1:0]},code==="RATE_LIMIT_EXCEEDED"?429:400);
 }
}
