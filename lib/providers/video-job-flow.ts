import {buildVideoRequest,parseVideoJob,type VideoModel} from "./video-catalog.ts";
type Job=NonNullable<ReturnType<typeof parseVideoJob>>;
type VideoRequest=NonNullable<ReturnType<typeof buildVideoRequest>>;
type Reply={status:number;body:unknown};
export type VideoJobTransport={
 // Transport is injected by the caller. This module has no credentials or network access.
 submit:(request:VideoRequest,signal:AbortSignal)=>Promise<Reply>;
 poll:(id:string,signal:AbortSignal)=>Promise<Reply>;
 content:(id:string,signal:AbortSignal)=>Promise<Response>;
};
const terminal=new Set(["failed","cancelled","expired"]);
export const VIDEO_POLL_MS=30000;
const MAX_VIDEO_BYTES=48*1024*1024;
function fail(code:string):never{throw Error(code);}
function cancelled(signal:AbortSignal){if(signal.aborted)fail("VIDEO_CANCELLED");}
function checkedJob(reply:Reply,status:number,id?:string):Job{
 if(reply.status!==status)fail("VIDEO_PROVIDER");
 const job=parseVideoJob(reply.body);
 if(!job||(id!==undefined&&job.id!==id))fail("VIDEO_INVALID_JOB");
 return job;
}
export async function createVideoJob(input:unknown,models:readonly VideoModel[],transport:VideoJobTransport,signal:AbortSignal){
 cancelled(signal);
 const request=buildVideoRequest(input,models);
 if(!request)fail("VIDEO_INVALID_REQUEST");
 // A submission is attempted once. Unknown results must not be resubmitted.
 const reply=await transport.submit(request,signal);
 cancelled(signal);
 return checkedJob(reply,202);
}
export async function refreshVideoJob(job:Job,transport:VideoJobTransport,signal:AbortSignal){
 cancelled(signal);
 if(!parseVideoJob(job))fail("VIDEO_INVALID_JOB");
 if(job.status==="completed"||terminal.has(job.status))return job;
 const next=checkedJob(await transport.poll(job.id,signal),200,job.id);
 cancelled(signal);
 return next;
}
export async function readCompletedVideo(job:Job,transport:VideoJobTransport,signal:AbortSignal,maxBytes=MAX_VIDEO_BYTES){
 cancelled(signal);
 if(!parseVideoJob(job)||job.status!=="completed")fail("VIDEO_NOT_READY");
 if(!Number.isSafeInteger(maxBytes)||maxBytes<12||maxBytes>MAX_VIDEO_BYTES)fail("VIDEO_SIZE");
 const response=await transport.content(job.id,signal);
 const type=response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
 const declared=response.headers.get("content-length");
 if(signal.aborted){void response.body?.cancel().catch(()=>{});fail("VIDEO_CANCELLED");}
 if(response.status!==200||response.headers.has("content-range")||!response.body||type!=="video/mp4"||(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>maxBytes))){
  void response.body?.cancel().catch(()=>{});
  fail("VIDEO_CONTENT");
 }
 const reader=response.body.getReader();const chunks:Uint8Array[]=[];let size=0,done=false;
 // Cancelling the reader settles a pending read even if the injected transport ignores abort.
 const onAbort=()=>{void reader.cancel().catch(()=>{});};
 signal.addEventListener("abort",onAbort,{once:true});
 try{
  while(true){
   cancelled(signal);
   const next=await reader.read();
   cancelled(signal);
   if(next.done){done=true;break;}
   size+=next.value.byteLength;if(size>maxBytes)fail("VIDEO_SIZE");
   chunks.push(next.value);
  }
  cancelled(signal);
  if(size<12||(declared!==null&&Number(declared)!==size))fail("VIDEO_CONTENT");
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  // MP4 container signature; this is not a full media decoder or moderation check.
  if(bytes[4]!==102||bytes[5]!==116||bytes[6]!==121||bytes[7]!==112)fail("VIDEO_CONTENT");
  return {bytes,mime:"video/mp4" as const};
 }finally{signal.removeEventListener("abort",onAbort);if(!done)void reader.cancel().catch(()=>{});reader.releaseLock();}
}
