import test from "node:test";
import assert from "node:assert/strict";
import {compressEvidence,followupQuery,mergeEvidence,SearchEvidenceCache,assessEvidence} from "../lib/core/research-intelligence.ts";
import {PrivateResponseCache,responseCacheEligible,cachedChatResponse} from "../lib/core/private-response-cache.ts";
import {rankKnowledge} from "../lib/core/knowledge-ranker.ts";
const row={title:"Model documentation",url:"https://example.com/doc",excerpt:"Token pricing and model limits. ".repeat(25)};
test("compression preserves citation order and limits passage size",()=>{
 const result=compressEvidence([row,{...row,url:"https://example.org/doc"}],"model token pricing",600);
 assert.equal(result.length,2);
 assert.equal(result[0].url,row.url);
 assert.ok(result.reduce((n,r)=>n+r.excerpt.length,0)<=600);
 assert.match(result[0].excerpt,/Token pricing/);
});
test("second research only for insufficient evidence and merges safe unique sources",()=>{
 assert.ok(followupQuery("NVIDIA ekran kartı fiyatları",[]));
 assert.equal(followupQuery("model pricing",Array.from({length:3},(_,i)=>({...row,url:(i===0?"https://example.org/":"https://example.com/")+i}))),null);
 assert.ok(followupQuery("model pricing",Array.from({length:3},(_,i)=>({...row,url:"https://example.com/"+i}))));
 assert.ok(assessEvidence("Gemini Claude",[{...row,excerpt:"Gemini model. ".repeat(20)}]).missing.includes("claude"));
 assert.equal(mergeEvidence([row],[row,{...row,url:"https://example.org/doc"},{...row,url:"https://127.0.0.1/"}]).length,2);
});
test("retrieval cache isolates accounts and expires",()=>{
 const c=new SearchEvidenceCache(120000,2);
 c.put("alice","query",[row],100);
 assert.equal(c.get("bob","query",101),undefined);
 assert.deepEqual(c.get("alice","query",101).map(r=>r.url),[row.url]);
 assert.equal(c.get("alice","query",120100),undefined);
});
test("response cache is isolated and has a strict eligibility gate",async()=>{
 const c=new PrivateResponseCache(1000,2);
 const key=c.key("a","exact");
 c.put(key,"reply",100);
 assert.equal(c.get(c.key("b","exact"),101),undefined);
 assert.equal(c.get(key,101),"reply");
 assert.equal(c.get(key,1100),undefined);
 const options={optIn:true,paid:false,research:false,attachments:false,project:false,gem:false,live:false,comparison:false,memoryOff:true,singleQuestion:true,customPrompt:false};
 assert.equal(responseCacheEligible(options),true);
 for(const k of ["paid","research","attachments","project","gem","live","comparison","customPrompt"])assert.equal(responseCacheEligible({...options,[k]:true}),false);
 for(const k of ["optIn","memoryOff","singleQuestion"])assert.equal(responseCacheEligible({...options,[k]:false}),false);
 const json=await cachedChatResponse("reply","model",false,10).json();
 assert.equal(json.usage.cacheHit,true);
 assert.equal(json.usage.costMicrousd,0);
 const sse=await cachedChatResponse("reply","model",true,10).text();
 assert.match(sse,/cacheHit/);
});
test("knowledge ranker prefers related documents, deduplicates and bounds evidence",()=>{
 const unrelated={fileName:"other.txt",content:"Botany and music."};
 const related={fileName:"prices.txt",content:"Model token pricing context limit. ".repeat(60)};
 const out=rankKnowledge("model token pricing",[unrelated,related,related]);
 assert.equal(out.length,1);
 assert.equal(out[0].fileName,"prices.txt");
 assert.ok(out[0].content.length<=1500);
 assert.deepEqual(rankKnowledge("unmatched", [related]),[]);
});
