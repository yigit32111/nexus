import {NextRequest} from "next/server";
import {POST as chat} from "../../chat/route";
import {getCoreAdmin,isCoreOwnerId} from "../../../../lib/core/permissions";
import {readJsonLimited} from "../../../../lib/core/request-guard";
import {benchmarkCase,MODEL_BENCHMARK_CASES,scoreBenchmark} from "../../../../lib/core/model-benchmark";
import {readSseData} from "../../../../lib/core/sse-data";
import {sanitizeMetrics,streamedTokenRate,type ResponseMetrics} from "../../../../lib/core/response-metrics";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store"};
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers});
async function owner(){const user=await getCoreAdmin().catch(()=>null);return Boolean(user&&isCoreOwnerId(user.id));}
export async function GET(){
 if(!await owner())return reply({error:"unauthorized"},401);
 return reply({mode:"fixed_cases",models:["auto"],paidEnabled:false,cases:MODEL_BENCHMARK_CASES.map(({id,category})=>({id,category}))});
}
export async function POST(req:Request){
 if(!await owner())return reply({error:"unauthorized"},401);
 if(req.headers.get("origin")!==new URL(process.env.NEXT_PUBLIC_APP_URL||req.url).origin)return reply({error:"invalid_origin"},403);
 const parsed=await readJsonLimited(req,512,4000);
 if(!parsed.ok)return reply({error:"invalid_request"},parsed.status);
 const v=parsed.value;
 if(Object.keys(v).length!==2||v.model!=="auto")return reply({error:"only_auto_fixed_cases_enabled"},400);
 const test=benchmarkCase(v.caseId);
 if(!test)return reply({error:"unknown_case"},400);
 // Use the actual authenticated chat path, including its usual quotas, routing and provider checks.
 // This endpoint cannot receive arbitrary prompts, user identifiers, or paid model overrides.
 const start=Date.now();
 try{
  const result=await chat(new NextRequest(new URL("/api/chat",req.url),{method:"POST",headers:{"Content-Type":"application/json"},signal:req.signal,body:JSON.stringify({model:"auto",messages:[{role:"user",content:test.prompt}],stream:true,preferences:{memoryMode:"off",webAccess:false,webSearch:false,skipResponseCache:true,style:"concise",thinkingMode:"balanced"}})}));
  if(!result.ok)return reply({caseId:test.id,status:result.status,elapsedMs:Date.now()-start,error:"chat_failed"},result.status);
  let text="",model:string|undefined,metrics:ResponseMetrics|undefined,incomplete=false,done=false;
  if(result.headers.get("content-type")?.includes("text/event-stream")&&result.body){
   for await(const frame of readSseData(result.body)){
    if(frame==="[DONE]"){done=true;continue;}
    try{
     const event=JSON.parse(frame);
     if(event.type==="content"&&typeof event.text==="string")text+=event.text.slice(0,4096-text.length);
     if(event.type==="completion_notice")incomplete=true;
     if(event.type==="usage"){metrics=sanitizeMetrics(event.usage);model=typeof event.usage?.model==="string"?event.usage.model:undefined;}
    }catch{incomplete=true;}
   }
  }else{
   const payload=await result.json();
   text=typeof payload.reply==="string"?payload.reply.slice(0,4096):"";
   model=typeof payload.model==="string"?payload.model:undefined;
   metrics=sanitizeMetrics(payload.usage);done=true;incomplete=Boolean(payload.completionNotice);
  }
  const measured=Boolean(model&&metrics&&!metrics.estimated&&!metrics.cacheHit&&done&&!incomplete);
  return reply({caseId:test.id,category:test.category,model: model??null,measured,passed:measured&&scoreBenchmark(test,text),elapsedMs:Date.now()-start,firstTokenMs:metrics?.firstTokenMs??null,totalMs:metrics?.latencyMs??null,tokenRate:metrics?streamedTokenRate(metrics)??null:null,promptTokens:metrics?.promptTokens??null,completionTokens:metrics?.completionTokens??null,costMicrousd:metrics?.costMicrousd??null,plannerMode:metrics?.plannerMode??null});
 }catch{return reply({caseId:test.id,error:"benchmark_failed",elapsedMs:Date.now()-start},502);}
}
