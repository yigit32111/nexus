import type {StageKey,StageMs} from "../core/response-metrics.ts";
/** Per-request timing. Keeps measurements isolated across concurrent chats. */
export function createChatTimings(clock:()=>number=Date.now){
 const stageMs:StageMs={};
 function addStage(stage:StageKey,ms:number){
  if(!Number.isFinite(ms))return;
  stageMs[stage]=(stageMs[stage]??0)+Math.max(0,Math.round(ms));
 }
 async function timed<T>(stage:StageKey,work:()=>PromiseLike<T>|T):Promise<T>{
  const start=clock();
  try{return await work();}
  finally{addStage(stage,clock()-start);}
 }
 return {stageMs,addStage,timed};
}
