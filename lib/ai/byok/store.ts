import "server-only";
import {createAdminClient} from "../../../utils/supabase/admin";
import {configured,type Envelope,open} from "./vault";
import {type ByokFlags, type Connection,type Provider,PersonalError,providers,identity,names} from "../types";
import {priceTable,rateFor} from "./policy";

export type Flags=ByokFlags;
export type Row=Connection&{revision:string;user_id:string};
export const fields="id,user_id,provider,label,last_four,enabled,status,verified_at,revision,models,budget";
export function database(){
 return createAdminClient((url,options)=>fetch(url,{...options,cache:"no-store",signal:AbortSignal.any([AbortSignal.timeout(5000),...(options?.signal?[options.signal]:[])])}));
}
export type Db=ReturnType<typeof database>;
export function allowed(flags:Flags){
 return providers.filter(p=>flags.enabled&&configured(process.env)&&!flags.disabled.includes(p)&&process.env["NEXUS_BYOK_"+p.toUpperCase()+"_ENABLED"]==="true");
}
export async function flagsOf(db:Db){
 const {data,error}=await db.from("nexus_byok_flags").select("enabled,accepting,disabled").single();
 if(error||!data)throw new PersonalError("CONNECTION_DISABLED");
 return data as Flags;
}
export async function connections(db:Db,user:string){
 const {data,error}=await db.from("nexus_provider_connections").select(fields).eq("user_id",user);
 if(error||!data)throw new PersonalError("CONNECTION_DISABLED");
 return data as Row[];
}
export function safeRow(row:Row):Connection{
 const table=priceTable(process.env.NEXUS_BYOK_RATES);
 const {id,label,provider,models,last_four,verified_at,enabled,budget,status}=row;
 return {id,label,provider,models:models.map(m=>({...m,ceiling:rateFor(table,provider,m.id)})),last_four,verified_at,enabled,budget,status};
}
export function catalog(rows:Row[],enabled:Provider[]){
 const table=priceTable(process.env.NEXUS_BYOK_RATES);
 return rows.filter(c=>c.enabled&&c.status==="CONNECTED"&&enabled.includes(c.provider)).flatMap(c=>c.models.map(m=>({
  id:identity(c,m.id),name:names[c.provider]+" · "+m.id,free:false,personal:true,available:true,
  contextLength:m.context,costPerMillion:rateFor(table,c.provider,m.id)??m.rate,
  description:names[c.provider],providerId:c.provider,
 })));
}
export async function readCredential(db:Db,row:Row){
 const {data,error}=await db.from("nexus_provider_credentials")
  .select("envelope,nexus_provider_connections!inner(user_id,revision)")
  .eq("connection_id",row.id).eq("nexus_provider_connections.user_id",row.user_id)
  .eq("nexus_provider_connections.revision",row.revision).single();
 if(error||!data)throw new PersonalError("CONNECTION_DISABLED");
 return open(row,data.envelope as Envelope,process.env);
}
export async function audit(db:Db,user_id:string,action:string,success:boolean,provider?:Provider){
 try{await db.from("nexus_byok_audit").insert({user_id,action,success,provider});}catch{/* Do not log underlying exceptions. */}
}
