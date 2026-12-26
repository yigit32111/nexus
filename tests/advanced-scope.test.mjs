import test from "node:test";
import assert from "node:assert/strict";
import {coalesceSearch,localEvidenceTTL,hostingQuery,researchKey} from "../lib/core/research-scope.ts";
import {SearchEvidenceCache} from "../lib/core/research-intelligence.ts";

test("only fixed technical terms from matching consented project leave the boundary",()=>{
 const data="• [Proje] SecretLab Next.js Redis mail@invalid.test private-token\n• [Proje] Other Python";
 assert.equal(hostingQuery("SecretLab için hosting araştır",data,true),"Next.js Redis hosting streaming pricing");
 assert.equal(hostingQuery("SecretLab için hosting araştır",data,false),"hosting streaming pricing");
});
test("concurrent readers share only a scoped flight and cancel separately",async()=>{
 const a=new AbortController(),b=new AbortController();
 const rows=[{title:"A",url:"https://example.org"}];
 let count=0;
 const task=async signal=>{count++;await new Promise(resolve=>setImmediate(resolve));assert.equal(signal.aborted,false);return rows;};
 const one=coalesceSearch("A","query",a.signal,task);
 const two=coalesceSearch("A","query",b.signal,task);
 const three=coalesceSearch("B","query",b.signal,task);
 a.abort();
 assert.deepEqual(await one,[]);
 assert.deepEqual(await two,rows);assert.deepEqual(await three,rows);
 assert.equal(count,2);
});
test("locale, scope and provider changes miss; expiration never extends on a read",()=>{
 const cache=new SearchEvidenceCache(),r={query:"API docs",topic:"general",mode:"DEEP",locale:"tr"};
 const k=researchKey(r,true,"public");
 cache.put("A",k,[{url:"https://example.org",title:"A"}],0,localEvidenceTTL(r.query));
 assert.ok(cache.get("A",k,3599999));
 for(const change of [{mode:"QUICK"},{locale:"en"},{fresh:true}])assert.equal(cache.get("A",researchKey({...r,...change},true,"public"),10),undefined);
 assert.equal(cache.get("B",k,10),undefined);
 assert.equal(cache.get("A",researchKey(r,true,"brave"),10),undefined);
 assert.equal(cache.get("A",k,3600000),undefined);
});

import {historyStart} from "../lib/core/context-budget.ts";
test("overflow removes whole old turns without cutting current code, versions or citations",()=>{
 const rows=[{role:"user",content:"old"},{role:"assistant",content:"7.3.0 [web 1]"},{role:"user",content:"```js\nx()\n```"}];
 assert.equal(historyStart(rows,2,10),2);
 assert.equal(historyStart(rows,2,500),0);
 assert.equal(historyStart(rows,2,-1),2);
});
import {referencesPrivateProject} from "../lib/core/research-scope.ts";
test("a private project cannot become a free-form search query",()=>{
 const memory="• [Proje] Project: Orion-42 Next.js";
 assert.ok(referencesPrivateProject("Orion-42 için Redis araştır",memory));
 assert.ok(referencesPrivateProject("Compare my project with Foo",""));
 assert.ok(!referencesPrivateProject("Next.js docs",memory));
});
test("negative caching requires explicit empty responses and stale definitions require a refresh",()=>{
 const cache=new SearchEvidenceCache();
 cache.put("A","empty",[],0);
 assert.equal(cache.get("A","empty",1),undefined);
 cache.put("A","empty",[],0,undefined,"confirmed-empty");
 assert.deepEqual(cache.get("A","empty",9999),[]);
 assert.equal(cache.get("A","empty",10000),undefined);
 cache.put("A","stable",[{title:"Stable",url:"https://example.org"}],10000,100,"stable");
 assert.equal(cache.get("A","stable",10100),undefined);
 assert.equal(cache.get("B","stable",10100,true),undefined);
 assert.match(cache.get("A","stable",10100,true)[0].coverage,/Refreshing/);
 assert.equal(cache.get("A","stable",40100,true),undefined);
 cache.put("A","key",[{title:"Title",url:"https://example.org"}],0);
 cache.invalidate("A","key");
 assert.equal(cache.get("A","key",1),undefined);
});
test("hosting never borrows technology from another project with the same first word",()=>{
 const records="• [Proje] Atlas Blue projemde Redis\n• [Proje] Atlas Red projemde Python\n• [Proje] Atlas Docker";
 assert.equal(hostingQuery("Atlas Blue için hosting",records,true),"Redis hosting streaming pricing");
 assert.equal(hostingQuery("Find hosting for Atlas Red",records,true),"Python hosting streaming pricing");
 assert.equal(hostingQuery("Find hosting for Atlas",records,true),"Docker hosting streaming pricing");
 assert.ok(referencesPrivateProject("Atlas Blue costs",records));
});
test("unknown project sharing a prefix does not inherit hosting requirements",()=>{
 const rows="• [Proje] Atlas Redis\n• [Proje] Atlas Red projemde Python";
 for(const query of ["Atlas Green için hosting", "Find hosting for Atlas Green"]){
  assert.equal(hostingQuery(query,rows,true),"hosting streaming pricing");
 }
});
