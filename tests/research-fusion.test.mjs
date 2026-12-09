import test from "node:test";
import assert from "node:assert/strict";
import {fuseResearchRanks} from "../lib/core/research-fusion.ts";
import {prepareWebSources} from "../lib/core/integrated-web-search.ts";
import {followupQuery} from "../lib/core/research-intelligence.ts";
const row=(name,extra={})=>({title:name,url:"https://example.com/"+name,excerpt:"Evidence for "+name,...extra});
test("RRF promotes shared documents but repeated copies in one list cannot inflate the score",()=>{
 const a=row("alpha"),b=row("beta"),c=row("gamma"),d=row("delta");
 const result=fuseResearchRanks([[a,b,b,b],[c,b],[d,b]]);
 assert.equal(result.rows[0].url,b.url);
 assert.equal(result.rows.length,4);
 const one=fuseResearchRanks([[a,b,b,b]]);
 assert.equal(one.rows[0].url,a.url);
 assert.ok(one.bonus.get(a.url)>one.bonus.get(b.url));
});
test("RRF canonicalizes tracking URLs and retains stronger original passages without trusting unsafe sources",()=>{
 const weak=row("alpha",{excerpt:"Headline",coverage:"Yayıncının RSS haber özeti"});
 const strong={...weak,url:weak.url+"?utm_source=test",excerpt:"Official document passage supporting the question.",coverage:"Resmî belge"};
 const result=fuseResearchRanks([[weak],[strong,{title:"Unsafe",url:"https://127.0.0.1/x"}]]);
 assert.equal(result.rows.length,1);assert.equal(result.rows[0].excerpt,strong.excerpt);
 assert.equal(result.rows[0].url,strong.url);
});
test("bounded fusion boost cannot replace query relevance or official evidence",()=>{
 const good=row("official",{title:"Türkiye enflasyon oranı",excerpt:"Türkiye enflasyon oranı resmî tablo",coverage:"Resmî belge"});
 const noise=row("noise",{title:"Football results",excerpt:"Football results",coverage:"Tavily sayfa alıntısı"});
 const f=fuseResearchRanks([[noise],[noise],[noise],[good]]);
 assert.equal(prepareWebSources(f.rows,true,false,"Türkiye enflasyon oranı",f.bonus)[0].url,good.url);
});
test("second pass preserves original named terms and historical years without repeating them",()=>{
 const query="OpenAI Google Anthropic 2025 API fiyatları karşılaştır";
 const next=followupQuery(query,[row("openai",{excerpt:"OpenAI API model pricing information. ".repeat(6)})]);
 assert.ok(next);assert.match(next,/Google/i);assert.match(next,/Anthropic/i);assert.match(next,/2025/);
 assert.equal((next.match(/2025/g)||[]).length,1);
});
