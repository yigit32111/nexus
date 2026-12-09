import test from "node:test";
import assert from "node:assert/strict";
import {premiumCatalog} from "../lib/billing/premium.ts";
import {affordableOutput, estimateReservation, chooseModel} from "../lib/core/model-policy.ts";
const model={id:"provider/text",context_length:64000,architecture:{input_modalities:["text"],output_modalities:["text"]},pricing:{prompt:"0.000001",completion:"0.000004"}};
test("only listed, priced text models with bounded charges enter the paid catalog",()=>{
 assert.deepEqual(premiumCatalog([model],[]),[]);
 assert.equal(premiumCatalog([model],[model.id])[0].completion,0.000004);
 for(const extra of [{active:false},{pricing:{...model.pricing,image:0.01}},{pricing:{...model.pricing,input_cache_write:0.1}},{pricing:{...model.pricing,completion:null}}])
  assert.equal(premiumCatalog([{...model,...extra}],[model.id]).length,0);
});

test("eligible current and older OpenAI and Claude chat models are discovered without batch or specialty entries", () => {
 const ids = ["openai/gpt-6.2-astra-pro", "openai/gpt-5-nano", "anthropic/claude-fable-5.2",
  "openai/gpt-oss-20b", "openai/gpt-6.2-astra:batch", "openai/gpt-5-image", "anthropic/claude-haiku-5.5:free"];
 assert.deepEqual(premiumCatalog(ids.map(id => ({...model, id}))).map(entry => entry.id), ids.slice(0, 4));
});

test("output cap adjusts expensive models to the existing budget and leaves affordable requests intact", () => {
 const premium = {...premiumCatalog([model], [model.id])[0], completion: 0.00005};
 const cap = affordableOutput(premium, 1500, 4096, 250_000);
 assert.ok(cap > 0 && cap < 4096);
 assert.ok(estimateReservation(premium, 1500, 0, false, cap) <= 250_000);
 assert.equal(affordableOutput(premium, 1500, 1024, 250_000), 1024);
 assert.equal(affordableOutput(premium, 300_000, 1024, 250_000), 0);
});

test("Claude pricing outside the chat token cap can be listed while cache cost is reserved", () => {
 const claude = {
  ...model,
  id: "anthropic/claude-haiku-5.5",
  pricing: {
   prompt: "0.0000001", completion: "0.0000005", web_search: "0.01",
   input_cache_read: "0.00000001", input_cache_write: "0.000000125", input_cache_write_1h: "0.0000002",
   overrides: [{ min_prompt_tokens: 100000, prompt: "0.0000005", completion: "0.0000025" }],
  },
 };
 const [available] = premiumCatalog([claude]);
 assert.equal(available.prompt, 0.0000001);
 assert.equal(available.cachedInputCeiling, 0.0000002);
 assert.ok(estimateReservation(available, 90000, 0, false) > 20_000);
 const unsafe = { ...claude, pricing: { ...claude.pricing, overrides: [{ min_prompt_tokens: 80000, prompt: 1 }] } };
 assert.deepEqual(premiumCatalog([unsafe]), []);
});

 test("token-priced premium vision capability follows verified modalities without expanding paid entitlement",()=>{
  const row={...model,architecture:{input_modalities:["text","image"],output_modalities:["text"]}};
  const [vision]=premiumCatalog([row],[row.id]);
  assert.equal(vision.vision,true);
  assert.equal(premiumCatalog([model],[model.id])[0].vision,false);
  assert.equal(premiumCatalog([row],[]).length,0);
  assert.equal(premiumCatalog([{...row,pricing:{...row.pricing,image:"0.01"}}],[row.id]).length,0);
  assert.equal(chooseModel([vision],row.id,"","inspect",1,8192)?.id,row.id);
  assert.equal(chooseModel([vision],"auto","","inspect",1,8192),undefined);
  assert.ok(estimateReservation(vision,8192,1,false,4096)>0);
 });
