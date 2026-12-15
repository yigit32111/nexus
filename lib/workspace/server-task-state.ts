import {validateCheckpoint,type TaskCheckpoint} from "./task-checkpoints.ts";
export const TASK_LEASE_MS=240000;
export type JobStatus="running"|"completed"|"paused"|"failed"|"cancelled"|"interrupted";
export type ServerTask={id:string;task:TaskCheckpoint;status:JobStatus;expires_at:string;mode:"single"|"remaining"};
export const validJobId=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
export function parseJobStart(body:unknown){
 if(!body||typeof body!=="object")return null;
 const x=body as Record<string,unknown>;
 if(!validJobId(x.id)||!(x.previous===null||validJobId(x.previous))||(x.mode!=="single"&&x.mode!=="remaining"))return null;
 const task=validateCheckpoint(x.task);
 if(!task||task.id!==x.id||task.steps.some(s=>!s.instruction.trim())||task.steps.every(s=>s.reply!==undefined))return null;
 return {id:x.id,previous:x.previous,mode:x.mode,task} as const;
}
export function decodeServerTask(value:unknown):ServerTask|null{
 if(!value||typeof value!=="object")return null;
 const x=value as Record<string,unknown>,task=validateCheckpoint(x.task);
 if(!validJobId(x.id)||!task||task.id!==x.id||!["running","completed","paused","failed","cancelled","interrupted"].includes(String(x.status))||typeof x.expires_at!=="string"||!Number.isFinite(Date.parse(x.expires_at))||(x.mode!=="single"&&x.mode!=="remaining"))return null;
 return {id:x.id,task,status:x.status as JobStatus,expires_at:x.expires_at,mode:x.mode};
}
export function expiredJob(job:ServerTask,now=Date.now()){return job.status==="running"&&Date.parse(job.expires_at)<=now;}
export function jobEnd(task:TaskCheckpoint):JobStatus{return task.steps.every(s=>s.reply!==undefined)?"completed":"paused";}
