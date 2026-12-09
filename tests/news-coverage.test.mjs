import test from "node:test";
import assert from "node:assert/strict";
import {broadTechNews,newsSearchQuery,filterDatedNews,dayKey} from "../lib/core/news-freshness.ts";
import {searchPlan} from "../lib/core/tavily-search.ts";
import {parsePublisherFeed,broadNewsFeeds} from "../lib/core/news-feeds.ts";
import {integratedResearchRequest,integratedSearch} from "../lib/core/integrated-web-search.ts";
const question="Bugünün dünyadaki en önemli 5 teknoloji haberi nedir?";
const now=new Date("2026-11-29T18:30:00Z");
test("global digest uses a focused international query, more results and one basic search",()=>{
 assert.equal(broadTechNews(question),true);
 const req=integratedResearchRequest([{role:"user",content:question}]);
 const plan=searchPlan(req,now);
 assert.match(plan.query,/global technology news/);
 assert.match(plan.query,/2026-11-29/);
 assert.equal(plan.max_results,20);
 assert.equal(plan.search_depth,"basic");
 assert.equal(plan.include_raw_content,false);
 assert.equal(plan.max_age_hours,undefined);
 assert.equal(plan.filter_by_published_date,true);
 assert.equal(newsSearchQuery("Bugünün NVIDIA teknoloji haberleri","day",now),"Bugünün NVIDIA teknoloji haberleri");
});
test("publisher feeds use safe publisher-specific links and actual feed dates",()=>{
 const xml='<rss><channel><item><title><![CDATA[New chip announcement]]></title><link>https://techcrunch.com/article/chip/</link><description><![CDATA[<p>Chip details</p>]]></description><pubDate>Sun, 29 Nov 2026 12:00:00 GMT</pubDate></item><item><title>Untrusted</title><link>https://example.com/article</link><pubDate>Sun, 29 Nov 2026 12:00:00 GMT</pubDate></item><item><title>Future</title><link>https://techcrunch.com/article/future</link><pubDate>Mon, 30 Nov 2026 12:00:00 GMT</pubDate></item></channel></rss>';
 const rows=parsePublisherFeed(xml,["techcrunch.com"],now);
 assert.equal(rows.length,1);
 assert.equal(rows[0].excerpt,"Chip details");
 assert.equal(rows[0].publishedAt,"2026-11-29");
 assert.equal(filterDatedNews(rows,"day",now).length,1);
 assert.equal(filterDatedNews([{title:"Opinion: old technology event",url:"https://example.com/opinion/article",publishedAt:"2026-11-29"}],"day",now).length,0);
});
test("broad digest combines public feed and Tavily without a second paid search",async()=>{
 const today=dayKey(new Date());
 const date=new Date(Date.now()-1000).toUTCString();
 let paid=0;
 const req=integratedResearchRequest([{role:"user",content:question}]);
 const rows=await integratedSearch(req,new AbortController().signal,async input=>{
  const u=new URL(input);
  if(u.hostname==="api.tavily.com"){paid++;return Response.json({results:[{title:"Technology news",url:"https://example.com/technology",content:"Category page",published_date:today}]});}
  if(u.hostname==="techcrunch.com")return new Response('<rss><channel><item><title>New startup funding</title><link>https://techcrunch.com/article/startup/</link><description>New startup funding announcement</description><pubDate>'+date+'</pubDate></item></channel></rss>');
  return new Response("",{status:503});
 },"","fixture",true);
 assert.equal(paid,1);
 if(dayKey(new Date(Date.now()-1000))===today)assert.ok(rows.some(r=>r.title==="New startup funding"));
 assert.ok(rows.every(r=>r.title!=="Technology news"));
});
test("unrelated or narrowly scoped requests do not fetch generic technology feeds",async()=>{
 let calls=0;
 const rows=await broadNewsFeeds("Bugünün NVIDIA haberleri","day",new AbortController().signal,async()=>{calls++;return new Response("")},now);
 assert.equal(calls,0);
 assert.deepEqual(rows,[]);
});
