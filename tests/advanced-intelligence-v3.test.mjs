import test from "node:test";
import assert from "node:assert/strict";
import {cosine,parseVectors,hybridRank,freeEmbeddingAvailable,semanticKnowledge} from "../lib/core/semantic-retrieval.ts";
import {nativeSources,nativeResearch} from "../lib/core/native-research.ts";
const model="nvidia/nemotron-3.5-embed-1b:free";
const catalog={data:[{id:model,pricing:{prompt:"0",completion:"0",request:"0",image:"0"}}]};
const vec=(n)=>Array.from({length:16},(_,i)=>i===n?1:0);
const embeddings=(vectors)=>({model,data:vectors.map((embedding,index)=>({embedding,index}))});
test("free embedding catalog fails closed on paid or expired models",()=>{
 assert.equal(freeEmbeddingAvailable(catalog),true);
 assert.equal(freeEmbeddingAvailable({data:[{...catalog.data[0],pricing:{prompt:"0.0001"}}]}),false);
 assert.equal(freeEmbeddingAvailable({data:[{...catalog.data[0],expiration_date:"2020-01-01"}]}),false);
 assert.equal(freeEmbeddingAvailable({data:[{id:model,pricing:{}}]}),false);
});
test("cosine and validated vectors reject malformed responses",()=>{
 assert.equal(cosine(vec(0),vec(0)),1);
 assert.equal(cosine(vec(0),vec(1)),0);
 assert.equal(cosine([NaN],[1]),0);
 assert.deepEqual(parseVectors(embeddings([vec(0),vec(1)]),2),[vec(0),vec(1)]);
 assert.equal(parseVectors({...embeddings([vec(0)]),usage:{cost:0.01}},1),null);
 assert.equal(parseVectors({...embeddings([vec(0)]),model:"different"},1),null);
 assert.equal(parseVectors(embeddings([[NaN]]),1),null);
});
test("semantic matches can retrieve a passage without exact query words",()=>{
 const rows=[{fileName:"a",content:"A photovoltaic panel converts sunlight."},{fileName:"b",content:"A historical account."}];
 const result=hybridRank("güneş enerjisi",rows,vec(0),[vec(0),vec(1)]);
 assert.equal(result[0].fileName,"a");
 assert.equal(result.length,1);
});
test("semantic integration uses a verified free model and falls back safely",async()=>{
 const rows=[{fileName:"a",content:"A photovoltaic panel converts sunlight."},{fileName:"b",content:"A historical account."}];
 let calls=0;
 const fake=async(url,options)=>{
  calls++;
  if(url.endsWith("/models"))return Response.json(catalog);
  const body=JSON.parse(options.body);
  assert.equal(body.model,model);
  assert.equal(body.provider.max_price.prompt,0);
  assert.equal(body.provider.allow_fallbacks,false);
  return Response.json(embeddings(body.input.map((_,i)=>vec(i))));
 };
 const out=await semanticKnowledge("güneş enerjisi",rows,"test",new AbortController().signal,fake);
 assert.equal(calls,3);assert.equal(out[0].fileName,"a");
 let attempted=0;
 const fallback=await semanticKnowledge("historical",rows,"test",new AbortController().signal,async()=>{attempted++;return Response.json({data:[]});});
 assert.equal(attempted,1);assert.equal(fallback[0].fileName,"b");
});
test("native retrieval accepts structured safe citations, not generated links",()=>{
 const row=(url,content="Evidence")=>({type:"url_citation",url_citation:{url,title:"Source",content}});
 const payload={choices:[{message:{content:"https://fake.example/a",annotations:[row("https://example.org/a"),row("http://localhost/a"),row("https://example.org/b","")]}}]};
 assert.equal(nativeSources(payload).length,1);
 assert.equal(nativeSources({choices:[{message:{content:"https://fake.example/a"}}]}).length,0);
});
test("native retrieval requires explicit dedicated credentials and bounds calls",async()=>{
 const signal=new AbortController().signal;
 let calls=0;
 const fake=async(url,options)=>{calls++;assert.ok(url.endsWith("/chat/completions"));const body=JSON.parse(options.body);assert.equal(body.max_tool_calls,1);assert.equal(body.tools[0].parameters.engine,"native");assert.equal(body.messages.length,2);return Response.json({choices:[{message:{annotations:[{type:"url_citation",url_citation:{url:"https://example.org/news",title:"Source",content:"Evidence"}}]}}]});};
 assert.deepEqual(await nativeResearch("public question",signal,fake,"",""),[]);
 assert.equal(calls,0);
 assert.equal((await nativeResearch("public question",signal,fake,"test","google/gemini-test")).length,1);
 assert.equal(calls,1);
});
