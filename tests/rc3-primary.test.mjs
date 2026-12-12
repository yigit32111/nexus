import test from "node:test";
import assert from "node:assert/strict";
import {reviewResearchAnswer} from "../lib/core/research-grounding.ts";
import {requestedRfcSection,extractRfcSection} from "../lib/core/rfc-section.ts";

const q="RFC 9110 bölüm 15.5.5 hangi HTTP durum kodunu tanımlar?";
const section="15.5.5.  404 Not Found";
const doc={url:"https://www.rfc-editor.org/rfc/rfc9110.txt",title:"RFC 9110 · "+section,excerpt:section.replace("  "," ")};
const review=answer=>reviewResearchAnswer(answer,[doc],q);
test("extracts exactly the requested body section and ignores contents",()=>{
 assert.equal(extractRfcSection("   "+section+"\n"+section+"\n15.5.6.  405 Method Not Allowed","15.5.5").body,section);
 assert.deepEqual(requestedRfcSection(q),{number:"9110",section:"15.5.5"});
 for(const ambiguous of [q+" RFC 7231",q+" § 12", "RFC 9110 section 1.1111"])assert.equal(requestedRfcSection(ambiguous),undefined);
});
test("rejects the adjacent HTTP code that appeared in a live answer",()=>{
 assert.doesNotMatch(review("405 — Method Not Allowed [web 1]"),/405/);
 const ok="404 — Not Found [web 1]";
 assert.equal(review(ok),ok);
});
test("a valid number with the wrong English status name is insufficient",()=>{
 assert.match(review("404 — Method Not Allowed [web 1]"),/doğrulanamadı/);
});
test("an unsupported status claim requires a citation to the actual section",()=>{
 assert.match(review("404 Not Found"),/doğrulanamadı/);
 assert.match(reviewResearchAnswer("404 [web 1]",[{...doc,url:"https://www.rfc-editor.org/rfc/rfc9110.pdf"}],q),/doğrulanamadı/);
});
test("an invented link cannot be returned as a verified source",()=>{
 assert.doesNotMatch(review("[RFC](https://www.rfc-editor.org/absent)"),/https:/);
});
test("a jointly attributed clause requires evidence from both named institutions",()=>{
 const sources=[{title:"DART",url:"https://science.nasa.gov/mission/dart/",excerpt:"DART and Hera"},{title:"Hera",url:"https://www.esa.int/Space_Safety/Hera",excerpt:"Hera"}];
 assert.match(reviewResearchAnswer("NASA ve ESA [web 1]. ESA [web 2].",sources,"NASA ve ESA resmi kaynak"),/doğrulanamadı/);
});
