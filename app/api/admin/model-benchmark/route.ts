import {retrievalSummary} from "../../../../lib/chat/retrieval-metrics";
import {NextRequest} from "next/server";
import {POST as chat} from "../../chat/route";
import {getCoreAdmin,isCoreOwnerId} from "../../../../lib/core/permissions";
import {readJsonLimited} from "../../../../lib/core/request-guard";
import {benchmarkCase,MODEL_BENCHMARK_CASES} from "../../../../lib/core/model-benchmark";
import {measureAutoChatResponse} from "../../../../lib/core/auto-chat-benchmark";
import {streamedTokenRate} from "../../../../lib/core/response-metrics";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store"};
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers});
async function owner(){const user=await getCoreAdmin().catch(()=>null);return Boolean(user&&isCoreOwnerId(user.id));}
export async function GET(){
 if(!await owner())return reply({error:"unauthorized"},401);
 return reply({retrieval:retrievalSummary(),mode:"fixed_cases",models:["auto"],paidEnabled:false,cases:MODEL_BENCHMARK_CASES.map(({id,category})=>({id,category}))});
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
  const {model,metrics,measured,passed}=await measureAutoChatResponse(result,test);
  return reply({caseId:test.id,category:test.category,model,measured,passed,elapsedMs:Date.now()-start,firstTokenMs:metrics?.firstTokenMs??null,totalMs:metrics?.latencyMs??null,tokenRate:metrics?streamedTokenRate(metrics)??null:null,promptTokens:metrics?.promptTokens??null,completionTokens:metrics?.completionTokens??null,costMicrousd:metrics?.costMicrousd??null,plannerMode:metrics?.plannerMode??null});
 }catch{return reply({caseId:test.id,error:"benchmark_failed",elapsedMs:Date.now()-start},502);}
}
