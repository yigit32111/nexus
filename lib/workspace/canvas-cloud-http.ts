import {CANVAS_CLOUD_MAX_BYTES,canvasCloudAccess,canvasCloudRolloutAllowed,parseCanvasCloudSnapshot,type CanvasCloudSnapshot} from "./canvas-cloud.ts";
import {readJsonLimited} from "../core/request-guard.ts";
import {FixedWindowRateGate} from "../core/fixed-window-rate-gate.ts";
import {validSpecialOrigin} from "../providers/special-origin.ts";
type Account={id:string;is_anonymous?:boolean};
type Result={data:unknown;error:unknown};
type Dependencies={
 env:Readonly<Record<string,string|undefined>>;
 verifiedUser:()=>Promise<Account|null>;
 isOwner:(id:string)=>boolean;
 read:(account:Account,signal:AbortSignal)=>Promise<Result>;
 write:(account:Account,snapshot:CanvasCloudSnapshot,signal:AbortSignal)=>Promise<Result>;
};
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"}});
export function createCanvasCloudHandlers(deps:Dependencies){
 const {env}=deps;
 const reads=new FixedWindowRateGate(30,60000),writes=new FixedWindowRateGate(12,60000);
 async function authorize(req:Request):Promise<Account|Response>{
  if(env.NEXUS_CANVAS_CLOUD_ENABLED!=="true")return reply({error:"disabled"},503);
  let account:Account|null;
  try{account=await deps.verifiedUser();}catch{return reply({error:"unauthorized"},401);}
  if(!account||account.is_anonymous===true)return reply({error:"unauthorized"},401);
  const owner=deps.isOwner(account.id);
  if(!canvasCloudRolloutAllowed(env,account,owner))return reply({error:"disabled"},503);
  if(!canvasCloudAccess(env,account,req.headers.get("X-Nexus-Canvas-Account"),owner))return reply({error:"account_changed"},409);
  return account;
 }
 async function GET(req:Request){
  const account=await authorize(req);
  if(account instanceof Response)return account;
  if(!reads.allow(account.id))return reply({error:"rate_limited"},429);
  if(req.signal.aborted)return reply({error:"invalid_request"},400);
  try{
   const {data,error}=await deps.read(account,AbortSignal.any([req.signal,AbortSignal.timeout(5000)]));
   if(error)return reply({error:"canvas_unavailable"},503);
   if(data===null)return reply({revision:0,doc:null});
   const snapshot=parseCanvasCloudSnapshot(data,false);
   return snapshot?reply(snapshot):reply({error:"invalid_snapshot"},503);
  }catch{return reply({error:"canvas_unavailable"},503);}
 }
 async function POST(req:Request){
  const account=await authorize(req);
  if(account instanceof Response)return account;
  if(!validSpecialOrigin(req,{NEXT_PUBLIC_APP_URL:env.NEXT_PUBLIC_APP_URL,RENDER_EXTERNAL_URL:env.RENDER_EXTERNAL_URL}))return reply({error:"invalid_origin"},403);
  if(!writes.allow(account.id))return reply({error:"rate_limited"},429);
  const body=await readJsonLimited(req,CANVAS_CLOUD_MAX_BYTES,5000);
  if(!body.ok)return reply({error:"invalid_request"},body.status);
  const snapshot=parseCanvasCloudSnapshot(body.value);
  if(!snapshot||req.signal.aborted)return reply({error:"invalid_request"},400);
  try{
   const {data,error}=await deps.write(account,snapshot,AbortSignal.any([req.signal,AbortSignal.timeout(5000)]));
   if(error)return reply({error:"canvas_unavailable"},503);
   if(data===null)return reply({error:"revision_conflict"},409);
   return data===snapshot.revision+1?reply({revision:data}):reply({error:"canvas_unavailable"},503);
  }catch{return reply({error:"canvas_unavailable"},503);}
 }
 return {GET,POST};
}
