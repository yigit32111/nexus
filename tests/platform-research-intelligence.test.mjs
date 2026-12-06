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
 const independent=Array.from({length:3},(_,i)=>({...row,url:(i===0?"https://example.org/":"https://example.com/")+i,excerpt:("Token pricing and model limits for "+["input tokens","output tokens","cached tokens"][i]+". ").repeat(15)}));
 assert.equal(followupQuery("model pricing",independent),null);
 const duplicates=independent.map((source,i)=>({...source,excerpt:i===1?row.excerpt.toUpperCase().replaceAll(".","!"):row.excerpt}));
 const quality=assessEvidence("model pricing",duplicates);
 assert.equal(quality.usable,3);
 assert.equal(quality.distinctHosts,2);
 assert.equal(quality.distinctExcerpts,1);
 assert.equal(quality.adequate,false);
 assert.ok(followupQuery("model pricing",duplicates));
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


test("research cache keeps recently used entries without extending TTL",()=>{
 const c=new SearchEvidenceCache(100,2);
 c.put("alice","a",[row],0);c.put("alice","b",[row],1);
 assert.ok(c.get("alice","a",2));
 c.put("alice","c",[row],3);
 assert.equal(c.get("alice","b",4),undefined);
 assert.ok(c.get("alice","a",4));
 assert.equal(c.get("alice","a",100),undefined);
});
test("research cache does not store empty sanitized results or replace valid sources",()=>{
 const c=new SearchEvidenceCache();
 c.put("alice","a",[row],0);
 c.put("alice","a",[{...row,url:"http://127.0.0.1/"}],1);
 assert.equal(c.get("alice","a",2)[0].url,row.url);
 c.put("alice","b",[{...row,url:"http://127.0.0.1/"}],2);
 assert.equal(c.get("alice","b",3),undefined);
 c.put("alice","x".repeat(4097),[row],3);
 assert.equal(c.get("alice","x".repeat(4097),4),undefined);
});
test("research cache enforces aggregate serialized UTF-8 payload budget",()=>{
 const source={title:"Belge",url:"https://example.com/doc",excerpt:"ş".repeat(300)};
 const c=new SearchEvidenceCache(100,10,1000);
 c.put("alice","a",[source],0);
 c.put("alice","b",[source],1);
 assert.equal(c.get("alice","a",2),undefined);
 assert.equal(c.get("alice","b",2)[0].excerpt,source.excerpt);
 c.put("alice","b",[{...source,excerpt:"ş".repeat(1000)}],3);
 assert.equal(c.get("alice","b",4)[0].excerpt,source.excerpt);
 assert.equal(c.get("bob","b",4),undefined);
});

test("near-identical syndicated passages do not satisfy research coverage",()=>{
 const base=Array.from({length:36},(_,i)=>"model pricing evidence item "+i+" includes a documented input value").join(". ");
 const rows=["first","second","third"].map((label,i)=>({...row,url:"https://source"+i+".example.com/article",excerpt:base.slice(0,850)+" "+label}));
 const quality=assessEvidence("model pricing",rows);
 assert.equal(quality.distinctExcerpts,3);assert.equal(quality.independentExcerptGroups,1);assert.equal(quality.adequate,false);
});

test("headline-only rows do not count as substantial independent evidence",()=>{
 const rows=Array.from({length:3},(_,i)=>({...row,url:"https://host"+i+".example.com/story",coverage:"Haber başlığı (tam metin değil)",excerpt:("model pricing headline "+i+" ").repeat(15)}));
 assert.equal(assessEvidence("model pricing",rows).usable,0);
});
test("merged evidence validates candidates first and prefers host diversity",()=>{
 const same=Array.from({length:6},(_,i)=>({...row,url:"https://example.com/"+i}));
 const different=[{...row,title:"Other",url:"https://example.org/article",excerpt:"Useful short evidence"},{...row,title:"",url:"https://example.org/article",excerpt:"x".repeat(1000)},{...row,url:"https://example.net/article",excerpt:"More evidence"}];
 const merged=mergeEvidence(same,different);
 assert.equal(merged.length,6);
 assert.ok(merged.some(x=>x.url==="https://example.org/article"&&x.title==="Other"));
 assert.ok(merged.some(x=>x.url==="https://example.net/article"));
 assert.equal(merged.filter(x=>x.url==="https://example.org/article").length,1);
});

test("research cache expires stale entries before evicting promoted live entries",()=>{
 const c=new SearchEvidenceCache(10,2);
 c.put("alice","a",[row],0);
 c.put("alice","b",[row],5);
 assert.ok(c.get("alice","a",8));
 c.put("alice","c",[row],10);
 assert.equal(c.get("alice","a",10),undefined);
 assert.ok(c.get("alice","b",10));
 assert.ok(c.get("alice","c",10));
});
test("research cache keeps absolute expiry after replacement and nonmonotonic timestamps",()=>{
 const c=new SearchEvidenceCache(10,4);
 c.put("alice","a",[row],10);
 c.put("alice","a",[{...row,title:"Replacement"}],12);
 c.put("alice","b",[row],0);
 c.put("alice","c",[row],11);
 assert.equal(c.get("alice","b",11),undefined);
 assert.equal(c.get("alice","a",20)[0].title,"Replacement");
 assert.ok(c.get("alice","c",20));
 assert.equal(c.get("alice","c",21),undefined);
 assert.equal(c.get("alice","a",22),undefined);
});
test("research compression preserves Turkish matching, source order and output budget",()=>{
 const source={...row,excerpt:"İstanbul hakkında bilgi. Antalya hakkında bilgi. İSTANBUL iklimi."};
 const result=compressEvidence([source],"İstanbul iklimi",20);
 assert.equal(result[0].url,source.url);
 assert.equal(result[0].excerpt,"İSTANBUL iklimi.");
});
