import test from "node:test";
import assert from "node:assert/strict";
import {rankKnowledge} from "../lib/core/knowledge-ranker.ts";
import {recallChats} from "../lib/workspace/intelligence.ts";
import {parseVectors} from "../lib/core/semantic-retrieval.ts";
test("identical passages in different files retain document provenance",()=>{
 const content="Bütçe planlaması raporunda aylık gelir ve giderler kaydedilir.";
 const hits=rankKnowledge("Bütçe planlaması",[{fileName:"a.txt",content},{fileName:"b.txt",content},{fileName:"a.txt",content}]);
 assert.deepEqual(hits.map(x=>x.fileName),["a.txt","b.txt"]);
});
test("history recall deduplicates repeated content and retains project boundary",()=>{
 const msg={role:"user",content:"Tekvando antrenmanı pazartesi."};
 const row=(id,project_id,content=msg.content)=>({id,project_id,title:id,messages:[{...msg,content}]});
 const result=recallChats([row("a","p"),row("b","p"),row("other","other","Tekvando salı.")],"Tekvando","current","p");
 assert.match(result,/a: Tekvando/);assert.doesNotMatch(result,/b:|other:|salı/);
});
test("embedding vectors reject ambiguous nonzero cost and all-zero vectors",()=>{
 const payload={model:"nvidia/nemotron-3.5-embed-1b:free",data:[{index:0,embedding:Array(16).fill(0.1)}],usage:{cost:0}};
 assert.ok(parseVectors(payload,1));
 assert.equal(parseVectors({...payload,usage:{cost:"0.01"}},1),null);
 assert.equal(parseVectors({...payload,data:[{index:0,embedding:Array(16).fill(0)}]},1),null);
});
