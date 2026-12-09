import test from "node:test";
import assert from "node:assert/strict";
import {assessEvidence,mergeEvidence} from "../lib/core/research-intelligence.ts";
const text="Güneş sistemi gezegenler, Güneş ve küçük gökcisimleri içerir. ".repeat(3);
test("unrelated long excerpts and RSS headlines are not sufficient evidence",()=>{
 const rows=[{title:"Güneş sistemi",url:"https://a.example.com/a",excerpt:text,coverage:"Yayıncının RSS haber özeti"},{title:"Siyaset",url:"https://b.example.com/b",excerpt:"Siyasi haber. ".repeat(10)},{title:"Astronomi",url:"https://c.example.com/c",excerpt:text}];
 const q=assessEvidence("Güneş sistemi nedir?",rows);
 assert.equal(q.usable,1);assert.equal(q.adequate,false);
});
test("a second pass upgrades a duplicate headline to a useful passage",()=>{
 const old={title:"Güneş sistemi",url:"https://a.example.com/a",excerpt:"Başlık",coverage:"Yayıncının RSS haber özeti"};
 const newer={...old,excerpt:text,coverage:"Tavily sayfa alıntıları"};
 const merged=mergeEvidence([old],[newer]);
 assert.equal(merged.length,1);assert.equal(merged[0].excerpt,text);
});
