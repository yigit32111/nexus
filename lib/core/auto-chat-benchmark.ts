import {scoreBenchmark,type BenchmarkCase} from "./model-benchmark.ts";
import {sanitizeMetrics,type ResponseMetrics} from "./response-metrics.ts";
import {readSseData} from "./sse-data.ts";

const MAX_ANSWER_CHARS=4096;

function benchmarkModel(value:unknown):string|null{
 return typeof value==="string"&&value.length<=180&&/^[a-z0-9._-]+\/[a-z0-9._:-]+$/i.test(value)?value:null;
}
function timingConsistent(metrics:ResponseMetrics){
 const {latencyMs,firstTokenMs}=metrics;
 return firstTokenMs===undefined||(latencyMs!==undefined&&firstTokenMs<=latencyMs);
}

/** NEXUS response evidence, not independent attestation of upstream provider identity. */
export async function measureAutoChatResponse(response:Response,test:BenchmarkCase){
 let text="",model:string|null=null,metrics:ResponseMetrics|undefined;
 let done=false,complete=false,incomplete=false;
 try{
 if(response.headers.get("content-type")?.includes("text/event-stream")&&response.body){
  let announced:string|null=null,modelSeen=false,usageSeen=false,statusSeen=false;
  for await(const frame of readSseData(response.body)){
   if(done){incomplete=true;continue;}
   if(frame==="[DONE]"){done=true;continue;}
   try{
    const event=JSON.parse(frame);
    if(event.type==="response_model"){
     if(modelSeen||statusSeen||usageSeen||text.length)incomplete=true;
     modelSeen=true;announced=benchmarkModel(event.model);
     if(!announced)incomplete=true;
    }
    if(event.type==="content"){
     if(!announced||statusSeen||usageSeen||typeof event.text!=="string")incomplete=true;
     else{
      if(text.length+event.text.length>MAX_ANSWER_CHARS)incomplete=true;
      text+=event.text.slice(0,MAX_ANSWER_CHARS-text.length);
     }
    }
    if(event.type==="completion_status"){
     if(statusSeen||usageSeen||!announced)incomplete=true;
     statusSeen=true;complete=event.status==="complete";
     if(!complete)incomplete=true;
    }
    if(event.type==="completion_notice"||event.type==="error")incomplete=true;
    if(event.type==="usage"){
     if(usageSeen||!statusSeen)incomplete=true;
     usageSeen=true;
     // Preserve first observed usage even when later frames invalidate the measurement.
     if(!metrics){metrics=sanitizeMetrics(event.usage);model=benchmarkModel(event.usage?.model);}
    }
   }catch{incomplete=true;}
  }
  if(!modelSeen||!announced||announced!==model||!statusSeen||!usageSeen)incomplete=true;
 }else{
  const payload=await response.json();
  const reply=typeof payload.reply==="string"?payload.reply:"";
  text=reply.slice(0,MAX_ANSWER_CHARS);
  model=benchmarkModel(payload.model);
  metrics=sanitizeMetrics(payload.usage);
  done=true;
  complete=payload.completionStatus==="complete";
  incomplete=Boolean(payload.completionNotice)||reply.length>MAX_ANSWER_CHARS||(payload.usage?.model!==undefined&&benchmarkModel(payload.usage.model)!==model);
 }
 }catch{incomplete=true;}
 const measured=Boolean(response.ok&&model&&metrics&&!metrics.estimated&&!metrics.cacheHit&&!metrics.costAnomaly&&metrics.costMicrousd!==undefined&&metrics.promptTokens>0&&metrics.completionTokens>0&&timingConsistent(metrics)&&text.trim()&&done&&complete&&!incomplete);
 return {model,metrics,measured,passed:measured&&scoreBenchmark(test,text)};
}
