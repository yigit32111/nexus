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
