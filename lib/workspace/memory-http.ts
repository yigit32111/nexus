import {memoryAccessAllowed,matchesMemoryAccount} from "./memory-access.ts";
import {FixedWindowRateGate} from "../core/fixed-window-rate-gate.ts";
import {readJsonLimited} from "../core/request-guard.ts";
import {validSpecialOrigin} from "../providers/special-origin.ts";
import {MEMORY_SNAPSHOT_MAX_BYTES,parseMemorySnapshotWrite,parseStoredMemorySnapshot,memoryRevision,type MemorySnapshot} from "./memory-snapshot.ts";

type VerifiedAccount={id:string;is_anonymous?:boolean};
type StoreResult={data:unknown;error:unknown};
type Dependencies={
 env:Readonly<Record<string,string|undefined>>;
 verifiedUser:()=>Promise<VerifiedAccount|null>;
 isOwner:(id:string)=>boolean;
 read:(user:VerifiedAccount,signal:AbortSignal)=>Promise<StoreResult>;
 write:(user:VerifiedAccount,snapshot:MemorySnapshot,signal:AbortSignal)=>Promise<StoreResult>;
};
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"}});
/** Shared HTTP implementation. Store adapters are called only with an authenticated account, never client-provided scope. */
export function createMemoryHandlers(deps:Dependencies){
 const {env,verifiedUser,isOwner}=deps;
 const reads=new FixedWindowRateGate(30,60000),writes=new FixedWindowRateGate(12,60000);
 async function authorize(req:Request):Promise<VerifiedAccount|Response>{
  if(env.NEXUS_DURABLE_MEMORY_ENABLED!=="true")return reply({error:"disabled"},503);
  let user:VerifiedAccount|null;
  try{user=await verifiedUser();}catch{return reply({error:"unauthorized"},401);}
  if(!user||user.is_anonymous===true)return reply({error:"unauthorized"},401);
  if(!memoryAccessAllowed(env,user.id,isOwner(user.id)))return reply({error:"disabled"},503);
  // Expected account is a stale-client guard, never an authorization credential.
  if(!matchesMemoryAccount(user.id,req.headers.get("X-Nexus-Memory-Account")))return reply({error:"account_changed"},409);
  return user;
 }
 async function GET(req:Request){
  const user=await authorize(req);
  if(user instanceof Response)return user;
  if(!reads.allow(user.id))return reply({error:"rate_limited"},429);
  if(req.signal.aborted)return reply({error:"invalid_request"},400);
  try{
   const {data,error}=await deps.read(user,AbortSignal.any([req.signal,AbortSignal.timeout(5000)]));
   if(error)return reply({error:"memory_unavailable"},503);
   if(data===null)return reply({revision:0,records:[]});
   const snapshot=parseStoredMemorySnapshot(data);
   return snapshot?reply(snapshot):reply({error:"invalid_snapshot"},503);
  }catch{return reply({error:"memory_unavailable"},503);}
 }
 async function POST(req:Request){
  const user=await authorize(req);
  if(user instanceof Response)return user;
  if(!validSpecialOrigin(req,{NEXT_PUBLIC_APP_URL:env.NEXT_PUBLIC_APP_URL,RENDER_EXTERNAL_URL:env.RENDER_EXTERNAL_URL}))return reply({error:"invalid_origin"},403);
  if(!writes.allow(user.id))return reply({error:"rate_limited"},429);
  const body=await readJsonLimited(req,MEMORY_SNAPSHOT_MAX_BYTES,5000);
  if(!body.ok)return reply({error:"invalid_request"},body.status);
  const snapshot=parseMemorySnapshotWrite(body.value);
  if(!snapshot||req.signal.aborted)return reply({error:"invalid_request"},400);
  try{
   const {data,error}=await deps.write(user,snapshot,AbortSignal.any([req.signal,AbortSignal.timeout(5000)]));
   if(error)return reply({error:"memory_unavailable"},503);
   if(data===null)return reply({error:"revision_conflict"},409);
   const revision=memoryRevision(data,false);
   return revision===snapshot.revision+1?reply({revision}):reply({error:"memory_unavailable"},503);
  }catch{return reply({error:"memory_unavailable"},503);}
 }
 return {GET,POST};
}
