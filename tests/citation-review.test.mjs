import test from "node:test";
import assert from "node:assert/strict";
import {reviewCitations} from "../lib/core/citation-review.ts";
import {auditCitedQuantities,auditWebCitations,resolveWebCitations} from "../lib/core/inline-web-citations.ts";

const sources=[
  {url:"https://example.org/a",title:"12 Mayıs 2025",publishedAt:"2025-05-12",excerpt:"Fee $20. Annual rate 3.5%."},
  {url:"https://example.org/b",title:"Second report",excerpt:"On 12 May 2025, the fee was USD 10.00."},
  {url:"https://example.com/note",title:"Empty"},
];

test("dates, percentages and amounts refer only to the associated excerpt, ignoring title and publication time",()=>{
 const {claims}=reviewCitations("12 Mayıs 2025 tarihinde oran %3,50 [web 1]. Fiyat 10 dolar [web 2].",sources);
 assert.equal(claims.length,2);
 assert.deepEqual(claims[0].values,[{label:"%3,50",foundIn:[1]},{label:"2025-05-12",foundIn:[]}]);
 assert.equal(claims[0].needsReview,true);
 assert.equal(claims[1].needsReview,false);
 assert.deepEqual(claims[1].values,[{label:"10 dolar",foundIn:[2]}]);
 const combined=reviewCitations("12.05.2025 tarihinde %3,5 [web 2] [web 1] [web 2].",sources).claims[0];
 assert.deepEqual(combined.ids,[2,1]);
 assert.deepEqual(combined.values.map(v=>v.foundIn),[[1],[2]]);
 assert.equal(combined.needsReview,false);
});

test("multiple dollar amounts on one line do not hide intervening markers as math",()=>{
 const answer="First $10 [web 1]. Then $20 [web 1].";
 assert.deepEqual(auditWebCitations(answer,sources),{markers:2,linkedSources:1,unresolved:0});
 assert.deepEqual(auditCitedQuantities(answer,sources),{checkedClaims:2,unmatchedClaims:1,unmatchedValues:1});
 assert.equal(resolveWebCitations(answer,sources).match(/Kaynak 1/g).length,2);
 const [claim]=reviewCitations("From $10 to $20 [web 1].",sources).claims;
 assert.deepEqual(claim.values,[{label:"$10",foundIn:[]},{label:"$20",foundIn:[1]}]);
});

test("minus signs and precise decimals are retained while ambiguous thousands remain excluded",()=>{
 const rows=[{...sources[0],excerpt:"-3.5% and 999999999999.000001 USD"}];
 const [a,b]=reviewCitations("Oran %3,5, 999999999999.000002 USD [web 1]. Oran %−3,50 ve 1,234 TL [web 1].",rows).claims;
 assert.deepEqual(a.values.map(v=>v.foundIn),[[],[]]);
 assert.deepEqual(b.values,[{label:"%−3,50",foundIn:[1]}]);
});

test("missing excerpts, invalid references and impossible calendar dates remain reviewable",()=>{
 const [empty,invalid,mixed]=reviewCitations("A [web 3]. B [web 0] [web 01] [web 4]. C [web 2] [web 9].",sources).claims;
 assert.deepEqual(empty.empty,[3]);assert.equal(empty.needsReview,true);
 assert.deepEqual(invalid.ids,[]);assert.equal(invalid.unresolved,true);
 assert.deepEqual(mixed.ids,[2]);assert.equal(mixed.needsReview,true);
 const bad=reviewCitations("2025-02-29 [web 1]",[{...sources[0],excerpt:"2025-02-29"}]);
 assert.deepEqual(bad.claims[0].values[0].foundIn,[]);
 assert.equal(reviewCitations("X [web 1]",[{...sources[0],url:"javascript:void(0)"}]).claims[0].unresolved,true);
});

test("protected text and surrounding sentences do not leak into the review",()=>{
 const answer="\x60[web 1]\x60 $x=20 [web 1]$ [web 2](https://example.org/)\n\x60\x60\x60txt\n[web 3]\n\x60\x60\x60\nUnrelated 50%. Result [web 1].";
 const {claims}=reviewCitations(answer,sources);
 assert.equal(claims.length,1);
 assert.equal(claims[0].statement,"Result");
 assert.deepEqual(claims[0].values,[]);
});

test("bounded review explicitly reports truncation and leaves the input untouched",()=>{
 const original=structuredClone(sources);
 const result=reviewCitations("Statement [web 1]. ".repeat(65),sources);
 assert.equal(result.limited,true);assert.equal(result.claims.length,64);
 assert.equal(reviewCitations("x".repeat(33000)+" [web 1]",sources).limited,true);
 assert.deepEqual(reviewCitations("No references.",sources),{claims:[],limited:false});
 assert.deepEqual(sources,original);
});
