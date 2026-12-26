// Run the same source harness against either checkout. All I/O is synthetic.
import {build} from "esbuild";
import assert from "node:assert/strict";
import {percentiles} from "./performance-samples.mjs";
const bundle=await build({
 stdin:{resolveDir:process.cwd(),contents:'export {gatherEvidence} from "./lib/chat/research-orchestrator"'},
 define:{"process.env":JSON.stringify({NEXUS_TAVILY_ENABLED:"true",TAVILY_API_KEY:"fixture"})},
 banner:{js:"export const network={};const fetch=(...args)=>network.send(...args);"},
 platform:"node",format:"esm",bundle:true,write:false,
 plugins:[{name:"offline",setup(b){
  b.onResolve({filter:/^server-only$/},()=>({path:"empty",namespace:"test"}));
  b.onLoad({filter:/.*/,namespace:"test"},()=>({contents:""}));
 }}],
});
const {gatherEvidence,network}=await import("data:text/javascript;base64,"+Buffer.from(bundle.outputFiles[0].contents).toString("base64"));
let calls=0,empty=false;
network.send=async(url,options)=>{
 if(String(url)!=="https://api.tavily.com/search")return new Response(null,{status:503});
 calls++;
 await new Promise(resolve=>setTimeout(resolve,3));
 options.signal.throwIfAborted();
 return Response.json({results:empty?[]:["alpha","beta","gamma"].map((name,i)=>({
  url:"https://"+name+".example.org/report",title:"Solar storage report "+name,
  content:"Solar storage evidence from "+name+" annual survey. Independent dataset on solar storage performance and efficiency. ".repeat(3),score:.99-i*.02
 }))});
};
const run=(mode,cacheKey,signal=new AbortController().signal,reserve=async()=>true)=>gatherEvidence({
 research:{query:"Solar storage evidence",topic:"general",manual:true,fresh:false,mode},
 userId:"fixture",signal,cacheKey,useCache:true,allowNative:false,reserve,
 intelligence:{enabled:true,multiStep:true,publicShort:true},
});
for(const mode of ["QUICK","STANDARD","DEEP"]){
 const cold=[],warm=[];
 calls=0;
 for(let i=-3;i<30;i++){
  const start=performance.now();
  const key=mode+i;
  const a=await run(mode,key);
  const middle=performance.now(),n=calls;
  assert.ok(a.webSources.length&&!a.sourceCacheHit);
  const b=await run(mode,key);
  const end=performance.now();
  assert.ok(b.sourceCacheHit&&b.webSources.length===a.webSources.length);
  assert.equal(n,calls);
  if(i>=0){cold.push(middle-start);warm.push(end-middle);}
 }
 console.log(JSON.stringify({mode,cold:percentiles(cold),warm:percentiles(warm),callsIncludingWarmup:calls}));
}
empty=true;calls=0;
const denied=await run("DEEP","denied",new AbortController().signal,async()=>false);
assert.equal(denied.webSources.length,0);
assert.equal(calls,1);
assert.equal((await run("QUICK","cancelled",AbortSignal.abort())).webSources.length,0);
assert.equal(calls,1);
