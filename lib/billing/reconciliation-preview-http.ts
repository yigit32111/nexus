import {FixedWindowRateGate} from "../core/fixed-window-rate-gate.ts";
import {validSpecialOrigin} from "../providers/special-origin.ts";
import type {ReconciliationPreviewReport} from "./reconciliation-preview.ts";
type Dependencies={
 env:Readonly<Record<string,string|undefined>>;
 verifiedUser:()=>Promise<{id:string;is_anonymous?:boolean}|null>;
 isOwner:(id:string)=>boolean;
 preview:(signal:AbortSignal)=>Promise<ReconciliationPreviewReport>;
};
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"}});
export function createReconciliationPreviewHandler(deps:Dependencies){
 const gate=new FixedWindowRateGate(1,60000);
 let busy=false;
 return async function POST(req:Request){
  const account=await deps.verifiedUser().catch(()=>null);
  if(!account||account.is_anonymous===true||!deps.isOwner(account.id))return reply({error:"unauthorized"},401);
  if(deps.env.NEXUS_RECONCILIATION_PREVIEW_ENABLED!=="true"||deps.env.NEXUS_PROVIDER_GENERATION_LOG_ENABLED!=="true")return reply({error:"disabled"},503);
  if(!validSpecialOrigin(req,{NEXT_PUBLIC_APP_URL:deps.env.NEXT_PUBLIC_APP_URL,RENDER_EXTERNAL_URL:deps.env.RENDER_EXTERNAL_URL})||!req.headers.get("origin"))return reply({error:"invalid_origin"},403);
  if(req.signal.aborted)return reply({error:"invalid_request"},400);
  // This endpoint accepts no selectors, request body or caller-supplied generation IDs.
  if(req.body!==null||new URL(req.url).search)return reply({error:"invalid_request"},400);
  if(busy||!gate.allow(account.id))return reply({error:"rate_limited"},429);
  busy=true;
  try{return reply(await deps.preview(AbortSignal.any([req.signal,AbortSignal.timeout(20000)])));}
  catch{return reply({error:"preview_unavailable"},503);}
  finally{busy=false;}
 };
}
