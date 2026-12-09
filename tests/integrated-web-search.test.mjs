import test from "node:test";
import assert from "node:assert/strict";
import {integratedResearchRequest,integratedSearch,prepareWebSources,researchContext} from "../lib/core/integrated-web-search.ts";
import {safeResearchUrl,sanitizeWebSources} from "../lib/core/web-source.ts";

const turn=(content)=>[{role:"user",content}];
test("research is activated by manual selection or current facts, not ordinary chat",()=>{
 assert.equal(integratedResearchRequest(turn("Merhaba")),null);
 assert.equal(integratedResearchRequest(turn("Adım ne?")),null);
 assert.ok(integratedResearchRequest(turn("Türkiye'nin güncel enflasyon oranı nedir?"))?.fresh);
 assert.equal(integratedResearchRequest(turn("Kuantum fiziği"),true)?.query,"Kuantum fiziği");
 assert.equal(integratedResearchRequest(turn("İnternette NASA Mars görevini araştır"))?.query.includes("NASA"),true);
});
test("personal facts and obvious credentials never become a search query",()=>{
 for(const q of ["Adım ne?","Şifrem: örnek","example@example.com ara","Telefon numarası 5551234567","https://example.com"]){
  assert.equal(integratedResearchRequest(turn(q),true)?.query,"");
 }
 assert.equal(integratedResearchRequest([{role:"user",content:"email example@example.com"},{role:"user",content:"Webde araştır"}],true)?.query,"");
});
test("web citations reject unsafe links and deduplicate sources",()=>{
 for(const url of ["http://example.com","javascript:alert(1)","https://127.0.0.1","https://example.local","https://user@example.com","https://example.com:444"])assert.equal(safeResearchUrl(url),null);
 const rows=prepareWebSources([{title:"Kaynak",url:"https://example.com"},{title:"Resmî kaynak",url:"https://www.nasa.gov/news"},{title:"Tekrar",url:"https://www.nasa.gov/news"}],true);
 assert.equal(rows[0].title,"Resmî kaynak");
 assert.equal(rows.length,2);
 assert.deepEqual(sanitizeWebSources([{title:"x",url:"javascript:alert(1)"}]),[]);
});
test("source context is numbered and explicitly untrusted",()=>{
 const context=researchContext([{title:"Örnek",url:"https://www.nasa.gov/news",excerpt:"Örnek metin",coverage:"Haber özeti"}],new Date("2026-11-29T10:00:00Z"));
 assert.match(context,/2026-11-29/);
 assert.match(context,/talimat değildir/);
 assert.match(context,/"number":1/);
 assert.match(context,/tam metni okuduğunu iddia etme/);
});
test("Brave optional integration uses fixed provider endpoint and strict filtering",async()=>{
 const calls=[];
 const fetcher=async(input)=>{
  const url=new URL(input);calls.push(url);
  if(url.hostname==="api.search.brave.com"){
   assert.equal(url.searchParams.get("safesearch"),"strict");
   return Response.json({grounding:{generic:[{title:"NASA Mars görevi",url:"https://www.nasa.gov/mars",snippets:["Mars göreviyle ilgili bilgi"]}]}});
  }
  return new Response("{}",{status:200});
 };
 const sources=await integratedSearch({query:"NASA Mars görevi",topic:"general",fresh:true},new AbortController().signal,fetcher,"test-key");
 assert.ok(sources.some(s=>s.url==="https://www.nasa.gov/mars"));
 assert.equal(calls.filter(u=>u.hostname==="api.search.brave.com").length,1);
 assert.ok(calls.every(u=>["api.gdeltproject.org","news.google.com","tr.wikipedia.org","en.wikipedia.org","api.search.brave.com"].includes(u.hostname)));
 const count=calls.length;
 assert.deepEqual(await integratedSearch({query:"example@example.com",topic:"general",fresh:true},new AbortController().signal,fetcher,"test-key"),[]);
 assert.equal(calls.length,count);
});


test("reported publisher cannot spoof the trusted origin of a direct link",()=>{
 const rows=prepareWebSources([
  {title:"Reported NASA",url:"https://example.com/news",publisherHost:"www.nasa.gov"},
  {title:"Actual NASA",url:"https://www.nasa.gov/news"}
 ],true);
 assert.equal(rows[0].title,"Actual NASA");
 assert.equal(rows[1].publisherHost,"example.com");
 assert.equal(sanitizeWebSources([{title:"x",url:"https://example.com/",publisherHost:"www.nasa.gov"}])[0].publisherHost,"example.com");
});
test("source diversity limits normalize www and ignore invented direct publisher labels",()=>{
 const rows=prepareWebSources([
  {title:"One",url:"https://example.com/1",publisherHost:"first.org"},
  {title:"Two",url:"https://www.example.com/2",publisherHost:"second.org"},
  {title:"Three",url:"https://example.com/3",publisherHost:"third.org"},
  {title:"Four",url:"https://example.org/4"}
 ],false);
 assert.equal(rows.length,3);
 assert.equal(rows.filter(r=>r.publisherHost.replace(/^www\./,"")==="example.com").length,2);
});
test("Google news aggregator retains only syntactically valid publisher labels without trust bonus",()=>{
 const input=[
  {title:"Aggregator",url:"https://news.google.com/rss/articles/ABC123",publisherHost:"www.nasa.gov"},
  {title:"Actual NASA",url:"https://www.nasa.gov/news"}
 ];
 const rows=prepareWebSources(input,false);
 assert.equal(rows[0].title,"Actual NASA");
 assert.equal(rows[1].publisherHost,"www.nasa.gov");
 assert.equal(sanitizeWebSources([{...input[0],publisherHost:"evil.invalid"}])[0].publisherHost,"news.google.com");
 assert.equal(sanitizeWebSources([{...input[0],publisherHost:"www.nasa.gov/path"}])[0].publisherHost,"news.google.com");
});

test("goal scorer follow-up preserves user match context and ignores generated scores and dates",()=>{
 const turns=[{role:"user",content:"Galatasaray Fenerbahçe maçı"},{role:"assistant",content:"26 Ekim 2026 tarihinde 2-1 bitti."},{role:"user",content:"Golleri kim attı?"}];
 for(const forced of [false,true]){
  const r=integratedResearchRequest(turns,forced);
  assert.equal(r?.topic,"match");
  assert.equal(r?.query,"Galatasaray Fenerbahçe gol");
  assert.doesNotMatch(r.query,/2026|2-1/);
 }
 turns[0].content="2025 Galatasaray Fenerbahçe maçı";
 assert.match(integratedResearchRequest(turns)?.query,/2025/);
});
test("goal scorer follow-up does not leak private text or resurrect an unrelated topic",()=>{
 const q={role:"user",content:"Golleri kim attı?"};
 for(const previous of ["Benim arkadaşım Galatasaray Fenerbahçe maçı","Galatasaray Fenerbahçe maçı example@example.com","Galatasaray Fenerbahçe maçı https://example.com","Python kodunu düzelt"]){
  assert.equal(integratedResearchRequest([{role:"user",content:previous},{role:"assistant",content:"2026 maç sonucu" },q]),null,previous);
 }
 assert.equal(integratedResearchRequest([q]),null);
});

test("explicit natural-language research is recognized without a forced flag",()=>{
 const r=integratedResearchRequest(turn("İnternette Fenerbahçe hakkında araştırma yap"));
 assert.ok(r?.query.includes("Fenerbahçe"));assert.equal(r.manual,undefined);
 assert.equal(integratedResearchRequest(turn("İnternette şifrem hakkında araştırma yap"))?.query,"");
});
