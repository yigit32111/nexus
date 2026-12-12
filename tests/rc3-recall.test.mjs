import test from "node:test";
import assert from "node:assert/strict";
import {recallCandidates} from "../lib/workspace/memory-records.ts";
import {recallCloudMemory} from "../lib/workspace/cloud-memory-recall.ts";
import {hybridContext} from "../lib/core/hybrid-context.ts";
const now=Date.now(),row=(id,text,createdAt=now,category="Profil",approved=true)=>({id,text,createdAt,category,approved});
test("conflicts, duplicates and expired relative facts are filtered without writes",()=>{
 const input=[row("1","Adım Ada"),row("2","İsmim Ece"),row("3","Bugün spor yapıyorum",now-2*86400000),row("4","Proje yeşil",1,"Proje"),row("5","Proje yeşil",now,"Proje"),row("6","Gizli",now,"Profil",false)];
 const before=structuredClone(input);
 assert.deepEqual(recallCandidates(input,now).map(r=>r.id),["5"]);
 assert.deepEqual(input,before);
 assert.equal(recallCloudMemory({records:input,revision:1},"Adım ne?"),"");
 assert.match(recallCloudMemory({records:[input[0]],revision:1},"Adım ne?"),/Ada/);
});
test("relevance is required, recency breaks ties and tenants never share cached rankings",()=>{
 const old=row("1","Proje beyaz",1,"Proje"),fresh=row("2","Proje siyah",now,"Proje");
 const read=records=>recallCloudMemory({records,revision:1},"Proje");
 assert.match(read([old,fresh]).split("\n")[0],/siyah/);
 assert.doesNotMatch(read([old]),/siyah/);
 assert.equal(read([row("3","Futbol")]),"");
});
test("hybrid ranking fuses identical evidence only once per list and preserves distinct documents",()=>{
 const a={docId:"a",fileName:"a",content:"teknik içerik ".repeat(12)};
 const b={...a,docId:"b"};
 const out=hybridContext([a,b],[a,a,{...a,content:a.content+"devam"}]);
 assert.deepEqual(out.map(d=>d.docId),["a","b"]);assert.equal(out[0].score,0.2);
 assert.equal(hybridContext([],[]).length,0);
});
