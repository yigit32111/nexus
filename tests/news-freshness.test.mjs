import test from "node:test";
import assert from "node:assert/strict";
import {newsWindow,filterDatedNews,dayKey,providerPublicationDay} from "../lib/core/news-freshness.ts";
import {searchPlan,parseTavilyResults} from "../lib/core/tavily-search.ts";
import {integratedResearchRequest,integratedSearch,researchContext} from "../lib/core/integrated-web-search.ts";
const question="Bugünün dünyadaki en önemli 5 teknoloji haberi nedir?";
const now=new Date("2026-11-29T21:30:00Z");
test("today news query preserves wording and requests publication-date filter",()=>{
 const req=integratedResearchRequest([{role:"user",content:question}]);
 assert.equal(req.query,question);
 assert.equal(req.topic,"news");
 assert.equal(req.newsWindow,"day");
 const plan=searchPlan(req,now);
 assert.equal(plan.topic,"news");
 assert.equal(plan.time_range,"day");
 assert.equal(plan.filter_by_published_date,true);
 assert.equal(plan.search_depth,"basic");
 assert.equal(newsWindow("Bu hafta teknoloji haberleri"),"week");
 assert.equal(newsWindow("NVIDIA'nın en yeni ekran kartı hangisi?"),undefined);
});
test("Istanbul day boundaries and article-specific dates",()=>{
 assert.equal(dayKey(now),"2026-11-30");
 const rows=[
  {title:"Old article",url:"https://example.com/old-article",publishedAt:"2026-11-18"},
  {title:"Technology News",url:"https://example.com/technology",publishedAt:"2026-11-30"},
  {title:"Undated article",url:"https://example.com/undated-article"},
  {title:"Indexed today",url:"https://example.com/indexed",publishedAt:"2026-11-30",coverage:"Haber dizini tarihi (yayın tarihi değil)"},
  {title:"Future",url:"https://example.com/future",publishedAt:"2026-12-01"},
  {title:"Yesterday",url:"https://example.com/yesterday",publishedAt:"2026-11-29"},
  {title:"New technology announcement",url:"https://example.com/announcement",publishedAt:"2026-11-30"}
 ];
 assert.deepEqual(filterDatedNews(rows,"day",now).map(x=>x.title),["New technology announcement"]);
 assert.deepEqual(filterDatedNews(rows,"week",now).map(x=>x.title),["Yesterday","New technology announcement"]);
});
test("all providers' stale, undated and category results are filtered",async()=>{
 const req=integratedResearchRequest([{role:"user",content:question}]);
 const today=dayKey(new Date());
 const rows=await integratedSearch(req,new AbortController().signal,async input=>{
  const u=new URL(input);
  if(u.hostname==="api.tavily.com")return Response.json({results:[
   {title:"Teknoloji Haberleri",url:"https://example.com/teknoloji",content:"category",published_date:today},
   {title:"Old news",url:"https://example.com/old",content:"old",published_date:"2020-01-01"},
   {title:"Undated",url:"https://example.com/article",content:"undated"},
   {title:"New announcement",url:"https://example.com/news/new-announcement",content:"specific news",published_date:today}
  ]});
  return new Response("",{status:503});
 },"","fixture",true);
 assert.equal(rows.length,1);
 assert.equal(rows[0].title,"New announcement");
 const context=researchContext(rows,now,"day");
 assert.match(context,/Olay tarihi ile yayın tarihini ayır/);
 assert.match(context,/Beş haber yoksa daha az haber ver/);
});

test("date-only provider dates are not rejected after local midnight",()=>{
 const result=parseTavilyResults({results:[{title:"New article",url:"https://example.com/news/article",content:"News evidence",published_date:"2026-11-30"},{title:"Future article",url:"https://example.com/news/future",content:"Future evidence",published_date:"2026-12-01"}]},"technology news",now);
 assert.equal(result[0].publishedAt,"2026-11-30");
 assert.equal(result[1].publishedAt,undefined);
});

test("impossible dates and ambiguous timestamps never become current publication dates",()=>{
 const now=new Date("2028-03-01T12:00:00Z");
 for(const value of ["2028-02-30","2027-02-29","2028-02-30T09:00:00Z","2028-03-01T09:00:00","March 1, 2028","2028-03-01T13:00:00Z"])assert.equal(providerPublicationDay(value,now),undefined,value);
 assert.equal(providerPublicationDay("2028-02-29",now),"2028-02-29");
 assert.equal(providerPublicationDay("2028-02-29T22:00:00Z",now),"2028-03-01");
 const rows=[{title:"Impossible date",url:"https://example.com/story",publishedAt:"2028-02-30"},{title:"Valid date",url:"https://example.com/story2",publishedAt:"2028-02-29"}];
 assert.deepEqual(filterDatedNews(rows,"week",now).map(x=>x.title),["Valid date"]);
 const parsed=parseTavilyResults({results:[{title:"Invalid date",url:"https://example.com/story",content:"News evidence",published_date:"2028-02-30"}]},"news",now);
 assert.equal(parsed[0].publishedAt,undefined);
});
