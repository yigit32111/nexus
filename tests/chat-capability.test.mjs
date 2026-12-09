import test from "node:test";
import assert from "node:assert/strict";
import {supportsTextChat} from "../lib/core/chat-capability.ts";
import {parseFreeCatalog} from "../lib/core/free-catalog.ts";
import {premiumCatalog} from "../lib/billing/premium.ts";
const row=(id,outputs,price="0")=>({id,name:id,context_length:64000,architecture:{input_modalities:["text","image"],output_modalities:outputs},pricing:{prompt:price,completion:price},supported_parameters:[]});
test("normal chat allows text output and visual input but no audio, image or video generation",()=>{
 assert.equal(supportsTextChat("google/gemini-test",row("x",["text"]).architecture),true);
 for(const outputs of [["text","audio"],["text","image"],["text","video"],["audio"],[],null,"text"])assert.equal(supportsTextChat("fixture/model",row("x",outputs).architecture),false);
});
test("Lyria is excluded even with incorrect text-only catalog metadata",()=>{
 for(const id of ["google/lyria-3-clip-preview","google/lyria-3-pro-preview","google/lyria-3.5"]){
  assert.equal(supportsTextChat(id,row(id,["text"]).architecture),false);
  assert.equal(parseFreeCatalog({data:[row(id,["text"])]},Date.now(),true).length,0);
  assert.equal(premiumCatalog([row(id,["text"],"0.00001")],undefined,true).length,0);
 }
});
test("both catalogs reject mixed output even when token price looks eligible",()=>{
 assert.deepEqual(parseFreeCatalog({data:[row("fixture/chat:free",["text"]),row("fixture/song:free",["text","audio"])]}).map(x=>x.id),["fixture/chat:free"]);
 assert.deepEqual(premiumCatalog([row("fixture/chat",["text"],"0.00001"),row("fixture/song",["text","audio"],"0.00001")],undefined,true).map(x=>x.id),["fixture/chat"]);
});
