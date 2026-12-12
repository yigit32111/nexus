import test from "node:test";
import assert from "node:assert/strict";
import {reviewResearchAnswer} from "../lib/core/research-grounding.ts";
import {sourceTopicScore,prepareWebSources} from "../lib/core/integrated-web-search.ts";
const q="NASA ve ESA için resmi kaynak göster";
const rows=[
 {title:"DART",url:"https://science.nasa.gov/mission/dart",excerpt:"September 26, 2022. Distance 12 km."},
 {title:"Hera",url:"https://www.esa.int/Hera",excerpt:"7 October 2024. Distance 23 km."}
];
test("claim dates require the actual day in the cited text, including Turkish month names",()=>{
 for(const day of ["26 Eylül 2022","2022-09-26","26.09.2022"]){
  const ok="NASA "+day+" [web 1]. ESA 7 Ekim 2024 [web 2].";
  assert.equal(reviewResearchAnswer(ok,rows,q),ok);
 }
 for(const day of ["25 Eylül 2022","31 Şubat 2022","2022-02-30","2022-09-25"]){
  assert.match(reviewResearchAnswer("NASA "+day+" [web 1]. ESA 7 Ekim 2024 [web 2].",rows,q),/doğrulanamadı/);
 }
});
test("a different citation or matching page publication day cannot supply a missing value",()=>{
 for(const answer of ["NASA 23 km [web 1]. ESA 12 km [web 2].","ESA [web 1]. NASA [web 2]."]){
  assert.match(reviewResearchAnswer(answer,rows,q),/doğrulanamadı/);
 }
 assert.match(reviewResearchAnswer("NASA 26 Eylül 2022 [web 1]",[{...rows[0],excerpt:"2022",publishedAt:"2022-09-26"}],"NASA kaynak"),/doğrulanamadı/);
});
test("date scoring never rewards impossible future dates",()=>{
 const items=["2021-01-01","2039-12-12","2025-02-30",new Date().toISOString()].map((publishedAt,i)=>({title:"sample",url:"https://src"+i+".example.org/",excerpt:"story",publishedAt}));
 assert.equal(prepareWebSources(items,true)[0].url,items[3].url);
 assert.equal(prepareWebSources(items,false)[0].url,items[0].url);
});

test("authority alone cannot outrank topical evidence, and variant lookup is deterministic",()=>{
 const offTopic={title:"NASA jobs",url:"https://www.nasa.gov/jobs/",excerpt:"NASA careers ".repeat(20)};
 const topical={title:"DART Dimorphos",url:"https://example.org/dart",excerpt:"DART Dimorphos mission ".repeat(8)};
 const question="NASA DART Dimorphos kaynak";
 assert.equal(prepareWebSources([offTopic,topical],false,false,question)[0].url,topical.url);
 assert.equal(prepareWebSources([offTopic,topical,rows[0]],false,false,question)[0].url,rows[0].url);
 assert.ok(sourceTopicScore("enflasyon oranı",{...topical,title:"Inflation rate"})>0);
 assert.ok(Number.isFinite(sourceTopicScore("constructor",topical)));
});
