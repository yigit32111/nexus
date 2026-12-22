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

test("prices next to math keep both citations and leave formula markers untouched",()=>{
 const answer="Ücret $10 [web 2]. Formül $x [web 9]$. Yeni ücret $ 20 [web 1].";
 assert.deepEqual(auditWebCitations(answer,sources),{markers:2,linkedSources:2,unresolved:0});
 assert.ok(resolveWebCitations(answer,sources).includes("$x [web 9]$"));
 const formulas="$ x [web 9] $ and $2x [web 7]$";
 assert.equal(resolveWebCitations(formulas,sources),formulas);
 assert.deepEqual(reviewCitations(answer,sources).claims.map(c=>c.values),[
   [{label:"$10",foundIn:[2]}],[{label:"$ 20",foundIn:[1]}],
 ]);
 assert.deepEqual(auditCitedQuantities("Price $10 [web 2]. Fee $ 20 [web 1].",sources),
   {checkedClaims:2,unmatchedClaims:0,unmatchedValues:0});
});

test("mixed Turkish and English grouping is exact and never matches just a trailing group",()=>{
 const rows=[{...sources[0],excerpt:"TRY 1500.5, €2,345,678.90, 1 500 dollars, 500 TL."}];
 const [a,b,c]=reviewCitations("₺1.500,50 ve 2.345.678,90 € [web 1]. 1\u202f500 USD [web 1]. 1 500 TL [web 1].",rows).claims;
 assert.deepEqual(a.values,[{label:"₺1.500,50",foundIn:[1]},{label:"2.345.678,90 €",foundIn:[1]}]);
 assert.deepEqual(b.values,[{label:"1\u202f500 USD",foundIn:[1]}]);
 assert.deepEqual(c.values,[{label:"1 500 TL",foundIn:[]}]);
 const [bad]=reviewCitations("1,500 USD, 2.300, 1.23.500 TL, ₺1,200,50 ve $5M [web 1].",rows).claims;
 assert.deepEqual(bad.values,[]);
});

test("scales and signs must match and a range hyphen does not negate an amount",()=>{
 const rows=[{...sources[0],excerpt:"$10, $20 million, -1.500,25 ₺, 3% to 5%."}];
 const text="$10 million ve 20 milyon dolar [web 1]. ₺−1,500.25 ve 1500,25 TL [web 1]. %3 - %5 [web 1].";
 const [a,b,c]=reviewCitations(text,rows).claims;
 assert.deepEqual(a.values,[{label:"$10 million",foundIn:[]},{label:"20 milyon dolar",foundIn:[1]}]);
 assert.deepEqual(b.values,[{label:"₺−1,500.25",foundIn:[1]},{label:"1500,25 TL",foundIn:[]}]);
 assert.deepEqual(c.values,[{label:"%3",foundIn:[1]},{label:"%5",foundIn:[1]}]);
 assert.deepEqual(auditCitedQuantities(text,rows),{checkedClaims:3,unmatchedClaims:2,unmatchedValues:2});
});

test("an inline omission does not hide earlier prose, expose protected values or separate an abbreviated date",()=>{
 const text="On Jan. 12, 2025, $10 per [report](https://example.org/) or \x60$88\x60 or $x [web 3]$ was due [web 1].";
 const [claim]=reviewCitations(text,sources).claims;
 assert.deepEqual(claim.values,[{label:"$10",foundIn:[]},{label:"2025-01-12",foundIn:[]}]);
 assert.deepEqual(claim.ids,[1]);
 assert.doesNotMatch(claim.statement,/example|88|web 3/u);
 const [tr]=reviewCitations("1.500,00 TL 12 Mayıs 2025'te ödendi [web 1].",sources).claims;
 assert.deepEqual(tr.values.map(v=>v.label),["1.500,00 TL","2025-05-12"]);
 const [en]=reviewCitations("It was $99 in May. Try 5 exercises [web 1].",sources).claims;
 assert.equal(en.statement,"Try 5 exercises");
 assert.deepEqual(en.values,[]);
});
