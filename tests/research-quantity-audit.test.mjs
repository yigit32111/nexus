import test from "node:test";
import assert from "node:assert/strict";
import {auditCitedQuantities} from "../lib/core/inline-web-citations.ts";
const src=(excerpt,i=1)=>({title:"Source "+i,url:"https://example.com/doc"+i,excerpt});
const rows=[src("Annual inflation was 29.77%. The API price is $0.10 per million tokens."),src("The published fee is EUR 3.50 and the share is 10%.",2)];
test("decimal separators, aliases and currency position normalize without conflating units",()=>{
 assert.deepEqual(auditCitedQuantities("Enflasyon %29,77 [web 1]. Fiyat 0,10 USD [web 1]. Ücret €3,50 [web 2].",rows),{checkedClaims:3,unmatchedClaims:0,unmatchedValues:0});
 assert.deepEqual(auditCitedQuantities("Oran %0,10 [web 1]. Ücret 3.50 USD [web 2].",rows),{checkedClaims:2,unmatchedClaims:2,unmatchedValues:2});
});
test("matching values in unrelated sources do not count unless they are cited",()=>{
 assert.deepEqual(auditCitedQuantities("Oran %10 [web 1].",rows),{checkedClaims:1,unmatchedClaims:1,unmatchedValues:1});
 assert.deepEqual(auditCitedQuantities("Oran %10, fiyat $0.10 [web 1] [web 2].",rows),{checkedClaims:1,unmatchedClaims:0,unmatchedValues:0});
});
test("exclude ambiguous thousands, uncited numbers, invalid references and protected text",()=>{
 const code="\x60\x60\x60text\n999 USD [web 1]\n\x60\x60\x60";
 assert.deepEqual(auditCitedQuantities("Amount 1,234 USD [web 1]. 2026 [web 1]. %999 [web 9]. "+code+" $x=99 [web 1]$ \x6099 USD [web 1]\x60",rows),{checkedClaims:0,unmatchedClaims:0,unmatchedValues:0});
 assert.deepEqual(auditCitedQuantities("No citation: $999.",rows),{checkedClaims:0,unmatchedClaims:0,unmatchedValues:0});
});
test("quantity checks are bounded and do not compare previous unrelated sentences",()=>{
 assert.deepEqual(auditCitedQuantities("Önceki ücret $999. Oran %10 [web 2].",rows),{checkedClaims:1,unmatchedClaims:0,unmatchedValues:0});
 assert.equal(auditCitedQuantities("Oran %10 [web 2]. ".repeat(100),rows).checkedClaims,64);
});
