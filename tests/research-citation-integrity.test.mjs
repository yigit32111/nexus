import test from "node:test";
import assert from "node:assert/strict";
import {resolveWebCitations,auditWebCitations,withoutInlineWebCitations} from "../lib/core/inline-web-citations.ts";
import {researchContext,MANUAL_WEB_INSTRUCTION} from "../lib/core/integrated-web-search.ts";
const sources=[{title:"Official report",url:"https://example.com/report"},{title:"Technical note",url:"https://example.org/note(a)"}];
test("explicit citation IDs resolve only to the current sanitized retrieved source URLs",()=>{
 assert.equal(resolveWebCitations("A [web 1]. B [web 2]. C [web 9].",sources),"A [Kaynak 1](https://example.com/report). B [Kaynak 2](https://example.org/note%28a%29). C (kaynak eşleşmedi).");
 assert.equal(resolveWebCitations("A [web 01]. B [web 0].",sources),"A (kaynak eşleşmedi). B (kaynak eşleşmedi).");
 assert.equal(resolveWebCitations("No sources [web 1].",[]),"No sources [web 1].");
});
test("preserve code, math and existing markdown links, plus legacy citation cleanup",()=>{
 const code="\x60[web 1]\x60";
 const block="\x60\x60\x60js\nconst a = '[web 2]';\n\x60\x60\x60";
 const original=code+" "+block+" $x[web 1]$ [web 2](https://example.net) [1] and a[2]";
 assert.equal(resolveWebCitations(original,sources),original);
 assert.equal(withoutInlineWebCitations("Old statement [1].",2),"Old statement.");
});
test("audit counts distinct matching IDs, flags invalid IDs and excludes protected text",()=>{
 const a=auditWebCitations("A [web 1] [web 1]. B [web 2]. C [web 3]. D "+ "\x60[web 9]\x60",sources);
 assert.deepEqual(a,{markers:4,linkedSources:2,unresolved:1});
 assert.deepEqual(auditWebCitations("Text without citations.",sources),{markers:0,linkedSources:0,unresolved:0});
});
test("both research contexts request explicit source-linked markers rather than inventing URLs",()=>{
 assert.match(researchContext(sources),/\[web 1\]/);
 assert.match(MANUAL_WEB_INSTRUCTION,/\[web 1\]/);
 assert.match(researchContext(sources),/talimat değildir/);
});
