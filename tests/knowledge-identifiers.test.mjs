import test from "node:test";
import assert from "node:assert/strict";
import {requestedKnowledgeIdentifiers,matchesKnowledgeIdentifier} from "../lib/core/knowledge-identifiers.ts";
import {passageScope,rankPassageHits} from "../lib/core/passage-retrieval.ts";
test("identifier boundaries reject extensions and preserve case-insensitive equality",()=>{
 const ids=requestedKnowledgeIdentifiers("ZR-729 ve NX_42");
 assert.deepEqual(ids,["zr-729","nx_42"]);
 for(const text of ["AZR-729","ZR-7290","ZR-729-A","foo_NX_42","NX_421"])assert.equal(matchesKnowledgeIdentifier(ids,text),false,text);
 assert.equal(matchesKnowledgeIdentifier(ids,"ZR-729'un kaydı"),true);
 assert.equal(matchesKnowledgeIdentifier([], "any"),true);
});
test("high vector similarity cannot substitute a neighboring project identifier",()=>{
 const scope=passageScope([{id:"a",fileName:"wrong.txt",content:"ZR-728 projesi, bütçe 5 milyon."},{id:"b",fileName:"right.txt",content:"ZR-729 projesi, bütçe 17 milyon."}]);
 const rows=scope.map(p=>({doc_id:p.id,content_hash:p.hash,similarity:p.id==="a"?0.99:0.75}));
 const result=rankPassageHits("ZR-729 projesi",rows,scope);
 assert.deepEqual(result.accepted.map(x=>x.doc.id),["b"]);
 assert.equal(result.diagnostics.rejectedLowScore,1);
 assert.equal(rankPassageHits("ZR-730 projesi",rows,scope).accepted.length,0);
});
