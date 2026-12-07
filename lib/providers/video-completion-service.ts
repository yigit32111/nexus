import "server-only";
import {createOpenRouterVideoTransport} from "./openrouter-video-transport";
import {createOpenRouterVideoCostReader} from "./openrouter-video-cost";
import {videoCompletionRpcOps} from "./video-completion-rpc";
import {videoPollRpcOps,listVideoPollCandidates} from "./video-poll-rpc";
import {createVideoPollCompletion} from "./video-poll-completion";
import {runVideoPollBatch} from "./video-poll-batch";
import type {VideoModerator} from "./video-safety";
/** Composition for a future trusted scheduler. Not registered as a route or timer.
 * A separately vetted full policy adapter is mandatory; no default allow or environment-only bypass. */
export async function runConfiguredVideoCompletionTick(moderator:VideoModerator|null,signal:AbortSignal){
 const disabled={status:"disabled" as const,selected:0,processed:0,outcomes:{}};
 if(process.env.NEXUS_VIDEO_COMPLETION_WORKER_ENABLED!=="true"||process.env.NEXUS_VIDEO_STORAGE_ENABLED!=="true"||!moderator||signal.aborted)return disabled;
 const key=process.env.OPENROUTER_API_KEY?.trim();
 if(!key)return disabled;
 try{
  const transport=createOpenRouterVideoTransport(key);
  const completion={...videoCompletionRpcOps(),cost:createOpenRouterVideoCostReader(key)};
  const run=createVideoPollCompletion(completion,{poll:transport.poll,content:transport.content},moderator);
  return await runVideoPollBatch(true,{...videoPollRpcOps(),list:listVideoPollCandidates,run},signal,1);
 }catch{return {status:"unavailable" as const,selected:0,processed:0,outcomes:{}};}
}
