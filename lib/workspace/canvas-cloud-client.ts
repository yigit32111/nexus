import {parseCanvasCloudSnapshot,type CanvasCloudSnapshot} from "./canvas-cloud.ts";
import type {CanvasDoc} from "../../types/nexus";
type Result<T>={ok:true;value:T}|{ok:false;reason:"conflict"|"disabled"|"unavailable"|"invalid"};
const failure=async(r:Response):Promise<Result<never>>=>{
 const body=await r.json().catch(()=>null);
 return {ok:false,reason:r.status===409?"conflict":r.status===503&&body?.error==="disabled"?"disabled":"unavailable"};
};
export async function readCanvasCloud(account:string,signal:AbortSignal,fetcher=fetch):Promise<Result<CanvasCloudSnapshot>>{
 if(!account||signal.aborted)return {ok:false,reason:"unavailable"};
 try{
  const r=await fetcher("/api/canvas/cloud",{headers:{"X-Nexus-Canvas-Account":account},cache:"no-store",signal});
  if(!r.ok)return failure(r);
  const value=parseCanvasCloudSnapshot(await r.json());
  return value&&(value.revision!==0||value.doc===null)&&!signal.aborted?{ok:true,value}:{ok:false,reason:"invalid"};
 }catch{return {ok:false,reason:"unavailable"};}
}
export async function writeCanvasCloud(account:string,revision:number,doc:CanvasDoc|null,signal:AbortSignal,fetcher=fetch):Promise<Result<number>>{
 const snapshot=parseCanvasCloudSnapshot({revision,doc});
 if(!snapshot)return {ok:false,reason:"invalid"};
 if(!account||signal.aborted)return {ok:false,reason:"unavailable"};
 try{
  const r=await fetcher("/api/canvas/cloud",{method:"POST",headers:{"Content-Type":"application/json","X-Nexus-Canvas-Account":account},body:JSON.stringify(snapshot),cache:"no-store",signal});
  if(!r.ok)return failure(r);
  const value=await r.json();
  return !signal.aborted&&value?.revision===revision+1?{ok:true,value:value.revision}:{ok:false,reason:"invalid"};
 }catch{return {ok:false,reason:"unavailable"};}
}
