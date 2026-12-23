import {parseCanvasCloudSnapshot,type CanvasCloudSnapshot} from "./canvas-cloud.ts";
import type {CanvasDoc} from "../../types/nexus";

/** Compare exactly the persisted fields. A matching editor string alone
 * cannot establish that a rename or newly saved version reached the cloud. */
export function matchesCanvasCopy(doc:CanvasDoc,copy:CanvasDoc):boolean {
 if(doc===copy)return true;
 if(doc.title!==copy.title||doc.language!==copy.language||doc.content!==copy.content||
    doc.activeVersionIndex!==copy.activeVersionIndex)return false;
 if(doc.versions===copy.versions)return true;
 const history=copy.versions;
 if(!doc.versions||!history||doc.versions.length!==history.length)return false;
 return doc.versions.every((v,i)=>{
  const saved=history[i];
  return v.id===saved.id&&v.label===saved.label&&v.createdAt===saved.createdAt&&v.content===saved.content;
 });
}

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
