import {chatPerformance} from "./performance.ts";
import type {StageKey,StageMs} from "../core/response-metrics.ts";
/** Per-request timing. Keeps measurements isolated across concurrent chats. */
export function createChatTimings(clock:()=>number=Date.now){
 const failures=new WeakMap<Error,StageKey>();
 const failureStage=(error:unknown)=>error instanceof Error?failures.get(error)??"unknown":"unknown";
 const stageMs:StageMs={};
 function addStage(stage:StageKey,ms:number){
  if(!Number.isFinite(ms))return;
  stageMs[stage]=(stageMs[stage]??0)+Math.max(0,Math.round(ms));
 }
 async function timed<T>(stage:StageKey,work:()=>PromiseLike<T>|T):Promise<T>{
  const start=clock();
  try{return await work();}
  catch(error){
   if(error instanceof Error&&!failures.has(error))failures.set(error,stage);
   throw error;
  }
  finally{addStage(stage,clock()-start);}
 }
 return {stageMs,addStage,timed,failureStage,observation:chatPerformance.start()};
}
