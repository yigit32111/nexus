import {scoreBenchmark,type BenchmarkCase} from "./model-benchmark.ts";
import {sanitizeMetrics,type ResponseMetrics} from "./response-metrics.ts";
import {readSseData} from "./sse-data.ts";

const MAX_ANSWER_CHARS=4096;

function benchmarkModel(value:unknown):string|null{
 return typeof value==="string"&&value.length<=180&&/^[a-z0-9._-]+\/[a-z0-9._:-]+$/i.test(value)?value:null;
}

export async function measureAutoChatResponse(response:Response,test:BenchmarkCase){
 let text="",model:string|null=null,metrics:ResponseMetrics|undefined;
 let done=false,complete=false,incomplete=false;
 try{
 if(response.headers.get("content-type")?.includes("text/event-stream")&&response.body){
  for await(const frame of readSseData(response.body)){
   if(done)continue;
   if(frame==="[DONE]"){done=true;continue;}
   try{
    const event=JSON.parse(frame);
    if(event.type==="content"&&typeof event.text==="string"){
     if(text.length+event.text.length>MAX_ANSWER_CHARS)incomplete=true;
     text+=event.text.slice(0,MAX_ANSWER_CHARS-text.length);
    }
    if(event.type==="completion_status"){
     complete=event.status==="complete";
     if(!complete)incomplete=true;
    }
    if(event.type==="completion_notice")incomplete=true;
    if(event.type==="usage"){
     metrics=sanitizeMetrics(event.usage);
     model=benchmarkModel(event.usage?.model);
    }
   }catch{incomplete=true;}
  }
 }else{
  const payload=await response.json();
  const reply=typeof payload.reply==="string"?payload.reply:"";
  text=reply.slice(0,MAX_ANSWER_CHARS);
  model=benchmarkModel(payload.model);
  metrics=sanitizeMetrics(payload.usage);
  done=true;
  complete=payload.completionStatus==="complete";
  incomplete=Boolean(payload.completionNotice)||reply.length>MAX_ANSWER_CHARS;
 }
 }catch{incomplete=true;}
 const measured=Boolean(response.ok&&model&&metrics&&!metrics.estimated&&!metrics.cacheHit&&!metrics.costAnomaly&&done&&complete&&!incomplete);
 return {model,metrics,measured,passed:measured&&scoreBenchmark(test,text)};
}
