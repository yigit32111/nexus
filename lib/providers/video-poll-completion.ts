import {completeVideoPipeline,type VideoCompletionOps} from "./video-completion-pipeline.ts";
import type {VideoJobTransport} from "./video-job-flow.ts";
import type {VideoModerator} from "./video-safety.ts";
import type {VideoPollOps} from "./video-poll-worker.ts";
/** Completion-only execution: no submission capability is accepted from the caller. */
export function createVideoPollCompletion(ops:VideoCompletionOps,readTransport:Pick<VideoJobTransport,"poll"|"content">,moderator:VideoModerator|null):VideoPollOps["run"]{
 const transport:VideoJobTransport={
  submit:async()=>{throw Error("VIDEO_SUBMISSION_DISABLED");},
  poll:(id,signal)=>readTransport.poll(id,signal),
  content:(id,signal)=>readTransport.content(id,signal)
 };
 return async(owner,id,signal)=>{
  if(!moderator||signal.aborted)return {status:"unavailable"};
  const result=await completeVideoPipeline(owner,id,ops,transport,moderator,signal);
  // Do not forward archive IDs, provider IDs or user records to scheduler output.
  return {status:result.status};
 };
}
