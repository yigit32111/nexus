import test from "node:test";
import assert from "node:assert/strict";
import {sanitizeWebSources,safeResearchUrl} from "../lib/core/web-source.ts";
import {fuseResearchRanks} from "../lib/core/research-fusion.ts";
import {boundedEvidencePrefix} from "../lib/core/evidence-boundaries.ts";
const row={title:"Report",url:"https://example.org/report"};
test("001 cap follows canonical dedup and invalid filtering",()=>{
 const other={...row,url:row.url+"?page=2"};
 assert.deepEqual(sanitizeWebSources([...Array(6).fill(row),other]).map(s=>s.url),[row.url,other.url]);
 assert.equal(sanitizeWebSources([{},row,{...row,url:row.url+"?utm_source=a"},other]).length,2);
});
test("002 encoded Unicode round-trips within logical and physical budgets",()=>{
 const url=safeResearchUrl(row.url+"/"+"ğ".repeat(400));
 assert.ok(url);assert.equal(safeResearchUrl(url),url);
 assert.equal(safeResearchUrl(row.url+"a".repeat(600)),null);
 assert.equal(safeResearchUrl(row.url+"ğ".repeat(600)),null);
});
test("003 one vote, best copy even within one list",()=>{
 const stronger={...row,excerpt:"longer evidence",publishedAt:"2025-01-01"};
 const f=fuseResearchRanks([[row,stronger]]);
 assert.equal(f.rows[0].excerpt,stronger.excerpt);
 assert.deepEqual(f.bonus,fuseResearchRanks([[row]]).bonus);
});
test("004 complete words and numeric tokens stay intact",()=>{
 for(const [s,n,want] of [["NEXUS AI raporu",9,"NEXUS AI…"],["NEXUS raporu",6,"NEXUS…"],["x 7.4.0 abc",6,"x…"],["x 12.01.2025 abc",10,"x…"],["🧠 iş bitti",6,"🧠 iş…"]])assert.equal(boundedEvidencePrefix(s,n),want);
});
test("005 trim before clipping and reject invisible titles",()=>{
 assert.equal(sanitizeWebSources([{...row,title:"\u200b \u2060"}]).length,0);
 assert.equal(sanitizeWebSources([{...row,title:" ".repeat(190)+"A   B "}])[0].title,"A B");
});
