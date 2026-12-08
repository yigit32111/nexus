import test from "node:test";
import assert from "node:assert/strict";
import {searchPlan,relevantPassages,parseTavilyResults,tavilySearch} from "../lib/core/tavily-search.ts";
import {integratedSearch} from "../lib/core/integrated-web-search.ts";

const request={query:"NVIDIA'nın en yeni ekran kartı hangisi?",topic:"general",fresh:true};
test("general provider requests bounded page text and safety filtering",()=>{
 const plan=searchPlan(request,new Date("2026-11-29"));
 assert.equal(plan.safe_search,true);
 assert.equal(plan.search_depth,"basic");
 assert.equal(plan.auto_parameters,false);
 assert.equal(plan.include_raw_content,"text");
 assert.equal(plan.include_answer,false);
 assert.equal(plan.max_age_hours,2160);
 assert.equal(plan.include_domains_mode,"prefer");
 assert.deepEqual(plan.include_domains,["nvidia.com"]);
 assert.equal(searchPlan({...request,query:"NVIDIA 2020 ekran kartı"},new Date("2026-11-29")).max_age_hours,undefined);
 assert.equal(searchPlan({...request,query:"En güncel astronomi keşfi"},new Date("2026-11-29")).include_domains,undefined);
});
test("page passages prioritize evidence even beyond introductory text",()=>{
 const raw="Navigation and unrelated filler. ".repeat(100)+"NVIDIA GPU GeForce RTX example specifications and release date November 2026.";
 const excerpt=relevantPassages(raw,"NVIDIA GPU GeForce RTX example",request.query);
 assert.match(excerpt,/specifications and release date/);
 assert.ok(excerpt.length<=1000);
});
test("provider results reject unsafe URLs, duplicates, weak or empty results and future dates",()=>{
 const rows=parseTavilyResults({results:[
 {title:"New GPU",url:"https://example.com/gpu",content:"GPU information",raw_content:"GPU specification evidence",score:.9,published_date:"2099-01-01"},
 {title:"duplicate",url:"https://example.com/gpu",content:"same"},
 {title:"unsafe",url:"https://127.0.0.1",content:"unsafe"},
 {title:"weak",url:"https://example.org/weak",content:"weak",score:.01},
 {title:"empty",url:"https://example.org/empty"}
 ]},request.query,new Date("2026-11-29"));
 assert.equal(rows.length,1);
 assert.equal(rows[0].publishedAt,undefined);
 assert.equal(rows[0].coverage,"Tavily sayfa içeriğinden ilgili alıntılar");
});
test("no provider calls without explicit opt-in and key",async()=>{
 let calls=0;
 const fetcher=async()=>{calls++;return Response.json({results:[]})};
 assert.deepEqual(await tavilySearch(request,new AbortController().signal,fetcher,"fixture",false),[]);
 assert.deepEqual(await tavilySearch(request,new AbortController().signal,fetcher,"",true),[]);
 assert.equal(calls,0);
});
test("unmapped topics use general search and selected model receives sources; no second paid provider call",async()=>{
 const calls=[];
 const req={query:"En güncel astronomi keşfi nedir?",topic:"general",fresh:true};
 const result=await integratedSearch(req,new AbortController().signal,async(input,init)=>{
  const url=new URL(input);calls.push(url.hostname);
  if(url.hostname==="api.tavily.com"){
   assert.equal(init.method,"POST");
   assert.equal(init.redirect,"error");
   const body=JSON.parse(init.body);
   assert.equal(body.safe_search,true);
   assert.equal(body.query,req.query);
   return Response.json({results:[{title:"Astronomy discovery",url:"https://observatory.example.com/discovery",content:"New astronomy discovery",raw_content:"Astronomy discovery details from the observatory",score:0.9}]});
  }
  return new Response("",{status:503});
 },"brave-fixture","tavily-fixture",true);
 assert.equal(calls.filter(x=>x==="api.tavily.com").length,1);
 assert.ok(!calls.includes("api.search.brave.com"));
 assert.equal(result[0].url,"https://observatory.example.com/discovery");
});
test("provider failure falls back to public sources, privacy checks run first",async()=>{
 const calls=[];
 const fetcher=async(input)=>{
  const url=new URL(input);calls.push(url.hostname);
  if(url.hostname==="tr.wikipedia.org")return Response.json({query:{pages:[{title:"Mars",pageid:1,extract:"Mars gezegeni"}]}});
  return new Response("",{status:503});
 };
 const result=await integratedSearch({query:"Mars",topic:"general",fresh:false},new AbortController().signal,fetcher,"","fixture",true);
 assert.ok(result.some(s=>s.url.includes("wikipedia.org")));
 const count=calls.length;
 assert.deepEqual(await integratedSearch({query:"example@example.com",topic:"general",fresh:true},new AbortController().signal,fetcher,"","fixture",true),[]);
 assert.equal(calls.length,count);
});
