import {isCoreOwnerId} from "../../../lib/core/permissions";
import {memoryAccessAllowed,matchesMemoryAccount} from "../../../lib/workspace/memory-access";
import {createClient} from "../../../utils/supabase/server";
import {createAdminClient} from "../../../utils/supabase/admin";
import {validSpecialOrigin} from "../../../lib/providers/special-origin";
import {FixedWindowRateGate} from "../../../lib/core/fixed-window-rate-gate";
import {readJsonLimited} from "../../../lib/core/request-guard";
import {MEMORY_SNAPSHOT_MAX_BYTES,parseMemorySnapshotWrite,parseStoredMemorySnapshot,memoryRevision} from "../../../lib/workspace/memory-snapshot";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reads=new FixedWindowRateGate(30,60000),writes=new FixedWindowRateGate(12,60000);
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"}});
async function verifiedUser(){
 try{const {data,error}=await (await createClient()).auth.getUser();return error?null:data.user;}catch{return null;}
}
export async function GET(req:Request){
 if(process.env.NEXUS_DURABLE_MEMORY_ENABLED!=="true")return reply({error:"disabled"},503);
 const user=await verifiedUser();
 if(!user)return reply({error:"unauthorized"},401);
 if(!memoryAccessAllowed(process.env,user.id,isCoreOwnerId(user.id)))return reply({error:"disabled"},503);
 // Expected account is a stale-client guard, never an authorization credential.
 if(!matchesMemoryAccount(user.id,req.headers.get("X-Nexus-Memory-Account")))return reply({error:"account_changed"},409);
 if(!reads.allow(user.id))return reply({error:"rate_limited"},429);
 try{
  const {data,error}=await createAdminClient().from("nexus_memory_snapshots")
   .select("revision,records").eq("user_id",user.id)
   .abortSignal(AbortSignal.any([req.signal,AbortSignal.timeout(5000)])).maybeSingle();
  if(error)return reply({error:"memory_unavailable"},503);
  if(data===null)return reply({revision:0,records:[]});
  const snapshot=parseStoredMemorySnapshot(data);
  return snapshot?reply(snapshot):reply({error:"invalid_snapshot"},503);
 }catch{return reply({error:"memory_unavailable"},503);}
}
export async function POST(req:Request){
 if(process.env.NEXUS_DURABLE_MEMORY_ENABLED!=="true")return reply({error:"disabled"},503);
 const user=await verifiedUser();
 if(!user)return reply({error:"unauthorized"},401);
 if(!memoryAccessAllowed(process.env,user.id,isCoreOwnerId(user.id)))return reply({error:"disabled"},503);
 // Expected account is a stale-client guard, never an authorization credential.
 if(!matchesMemoryAccount(user.id,req.headers.get("X-Nexus-Memory-Account")))return reply({error:"account_changed"},409);
 if(!validSpecialOrigin(req,{NEXT_PUBLIC_APP_URL:process.env.NEXT_PUBLIC_APP_URL,RENDER_EXTERNAL_URL:process.env.RENDER_EXTERNAL_URL}))return reply({error:"invalid_origin"},403);
 if(!writes.allow(user.id))return reply({error:"rate_limited"},429);
 const body=await readJsonLimited(req,MEMORY_SNAPSHOT_MAX_BYTES,5000);
 if(!body.ok)return reply({error:"invalid_request"},body.status);
 const snapshot=parseMemorySnapshotWrite(body.value);
 if(!snapshot||req.signal.aborted)return reply({error:"invalid_request"},400);
 try{
  const {data,error}=await createAdminClient().rpc("nexus_memory_snapshot_write",{p_user:user.id,p_expected:snapshot.revision,p_records:snapshot.records})
   .abortSignal(AbortSignal.any([req.signal,AbortSignal.timeout(5000)]));
  if(error)return reply({error:"memory_unavailable"},503);
  if(data===null)return reply({error:"revision_conflict"},409);
  const revision=memoryRevision(data,false);
  return revision===snapshot.revision+1?reply({revision}):reply({error:"memory_unavailable"},503);
 }catch{return reply({error:"memory_unavailable"},503);}
}
