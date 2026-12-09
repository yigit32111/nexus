import {DIAGNOSTIC_VERSION,diagnosticFixtureReport,embeddingFixture,retrievalFixture} from "./diagnostic-fixtures.ts";
import {readBenchmark} from "./developer-report.ts";
const versions=["2025-03-26","2025-06-18","2025-11-25"];
const schema={type:"object",properties:{},additionalProperties:false};
const annotations={readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false};
export const developerTools=[
 {name:"get_system_health",description:"Check that NEXUS's public MCP transport is responding. No database, account or provider health is exposed.",inputSchema:schema,annotations},
 {name:"test_embedding_fixture",description:"Run a local synthetic embedding-parser regression suite. Does NOT call the live embedding provider.",inputSchema:schema,annotations},
 {name:"test_retrieval_fixture",description:"Run local retrieval regressions with recorded synthetic scores. Does NOT search private documents or call the provider.",inputSchema:schema,annotations},
 {name:"get_latest_live_benchmark",description:"Read the optional, owner-published fixed fictional embedding benchmark, available for 10 minutes in this process. Does not trigger inference or expose account data.",inputSchema:schema,annotations},
 {name:"run_diagnostics",description:"Run all fixed local synthetic developer diagnostics. No account data, external API calls, or production writes.",inputSchema:schema,annotations}
];
const isRecord=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
type RpcResult={status:number;body:unknown};
const error=(id:unknown,code:number,message:string,status=200):RpcResult=>({status,body:{jsonrpc:"2.0",id:id??null,error:{code,message}}});
const ok=(id:unknown,result:unknown):RpcResult=>({status:200,body:{jsonrpc:"2.0",id,result}});
export function handleDeveloperRpc(input:unknown):RpcResult{
 if(!isRecord(input)||input.jsonrpc!=="2.0"||typeof input.method!=="string")return error(null,-32600,"Invalid Request",400);
 const id=input.id;
 if(id===undefined){
  if(input.method==="notifications/initialized"||input.method==="notifications/cancelled")return {status:202,body:null};
  return error(null,-32600,"Invalid notification",400);
 }
 if(typeof id!=="string"&&!(typeof id==="number"&&Number.isSafeInteger(id)))return error(null,-32600,"Invalid Request",400);
 const p=input.params;
 if(p!==undefined&&!isRecord(p))return error(id,-32602,"Invalid params");
 if(input.method==="initialize"){
  const v=isRecord(p)?p.protocolVersion:undefined;
  return ok(id,{protocolVersion:typeof v==="string"&&versions.includes(v)?v:"2025-11-25",capabilities:{tools:{listChanged:false}},serverInfo:{name:"nexus-developer",version:DIAGNOSTIC_VERSION},instructions:"Public, read-only synthetic diagnostics. No private data, model inference, server shell or admin actions."});
 }
 if(input.method==="ping")return ok(id,{});
 if(input.method==="tools/list")return ok(id,{tools:developerTools});
 if(input.method!=="tools/call")return error(id,-32601,"Method not found");
 if(!isRecord(p)||typeof p.name!=="string"||(p.arguments!==undefined&&(!isRecord(p.arguments)||Object.keys(p.arguments).length>0)))return error(id,-32602,"Only fixed tools without arguments are allowed");
 let result:unknown;
 switch(p.name){
  case "get_system_health":result={version:DIAGNOSTIC_VERSION,mcp:"responding",mode:"public_read_only",liveProviderTested:false,liveDatabaseTested:false};break;
  case "test_embedding_fixture":result=embeddingFixture();break;
  case "test_retrieval_fixture":result=retrievalFixture();break;
  case "get_latest_live_benchmark":result=readBenchmark()??{available:false,reason:"no_published_report"};break;
  case "run_diagnostics":result=diagnosticFixtureReport();break;
  default:return error(id,-32602,"Unknown tool");
 }
 return ok(id,{content:[{type:"text",text:JSON.stringify(result)}]});
}
