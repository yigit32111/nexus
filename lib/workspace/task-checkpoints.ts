import type {WorkflowStage} from "./agent-engine";
import type {TaskOutput} from "./task-plan";
export type TaskCheckpoint={id:string;topic:string;output:TaskOutput;steps:WorkflowStage[];updatedAt:number};
export const TASK_CHECKPOINT_LIMIT=12;
const MAX_STORAGE=1000000;
const validId=(v:unknown):v is string=>typeof v==="string"&&/^[a-zA-Z0-9_-]{1,80}$/.test(v);
export function taskCheckpointKey(account:string){if(!validId(account))throw Error("account");return "nexus-work-checkpoints-v1:"+account;}
const bounded=(v:unknown,max:number):v is string=>typeof v==="string"&&v.length<=max&&!v.includes("\0");
const outputs=new Set<TaskOutput>(["docx","pdf","pptx","txt"]);
export function validateCheckpoint(value:unknown):TaskCheckpoint|null{
 if(!value||typeof value!=="object")return null;
 const x=value as Record<string,unknown>;
 if(!validId(x.id)||!bounded(x.topic,2000)||!x.topic.trim()||typeof x.output!=="string"||!outputs.has(x.output as TaskOutput)||typeof x.updatedAt!=="number"||!Number.isSafeInteger(x.updatedAt)||x.updatedAt<0||x.updatedAt>=8640000000000000||!Array.isArray(x.steps)||x.steps.length<1||x.steps.length>4)return null;
 const steps:WorkflowStage[]=[];let unfinished=false;
 for(const raw of x.steps){
  if(!raw||typeof raw!=="object"||!bounded(raw.instruction,1000))return null;
  if(raw.reply===undefined){if(raw.model!==undefined)return null;unfinished=true;steps.push({instruction:raw.instruction});continue;}
  if(unfinished||!raw.instruction.trim()||!bounded(raw.reply,12000)||!raw.reply.trim()||!bounded(raw.model,180)||!raw.model.trim())return null;
  steps.push({instruction:raw.instruction,reply:raw.reply,model:raw.model});
 }
 return {id:x.id,topic:x.topic,output:x.output as TaskOutput,updatedAt:x.updatedAt,steps};
}
type Reader=Pick<Storage,"getItem">;
type Writer=Pick<Storage,"getItem"|"setItem">;
export function readTaskCheckpoints(storage:Reader,account:string):TaskCheckpoint[]{
 const raw=storage.getItem(taskCheckpointKey(account));if(raw===null)return [];
 if(raw.length>MAX_STORAGE)throw Error("storage");
 const value=JSON.parse(raw);if(!value||value.version!==1||!Array.isArray(value.tasks)||value.tasks.length>TASK_CHECKPOINT_LIMIT)throw Error("storage");
 const tasks:TaskCheckpoint[]=[],ids=new Set<string>();
 for(const item of value.tasks){const task=validateCheckpoint(item);if(!task||ids.has(task.id))throw Error("storage");ids.add(task.id);tasks.push(task);}
 return tasks.sort((a,b)=>b.updatedAt-a.updatedAt);
}
export function saveTaskCheckpoint(storage:Writer,account:string,task:TaskCheckpoint,expected?:number):TaskCheckpoint[]{
 const valid=validateCheckpoint(task);if(!valid)throw Error("invalid");
 const list=readTaskCheckpoints(storage,account),previous=list.find(x=>x.id===valid.id);
 if(expected===undefined?!!previous:!previous||previous.updatedAt!==expected)throw Error("conflict");
 if(!previous&&list.length>=TASK_CHECKPOINT_LIMIT)throw Error("limit");
 if(previous)valid.updatedAt=Math.max(valid.updatedAt,previous.updatedAt+1);
 if(!validateCheckpoint(valid))throw Error("invalid");
 const next=[valid,...list.filter(x=>x.id!==valid.id)].sort((a,b)=>b.updatedAt-a.updatedAt);
 const raw=JSON.stringify({version:1,tasks:next});if(raw.length>MAX_STORAGE)throw Error("limit");
 storage.setItem(taskCheckpointKey(account),raw);return next;
}
export function deleteTaskCheckpoint(storage:Writer,account:string,id:string,expected:number){
 const list=readTaskCheckpoints(storage,account);if(!list.some(x=>x.id===id&&x.updatedAt===expected))throw Error("conflict");
 const next=list.filter(x=>x.id!==id);storage.setItem(taskCheckpointKey(account),JSON.stringify({version:1,tasks:next}));return next;
}
