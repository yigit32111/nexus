import test from "node:test";
import assert from "node:assert/strict";
import {premiumCatalog} from "../lib/billing/premium.ts";
import {estimateReservation} from "../lib/core/model-policy.ts";
const model={id:"provider/text",context_length:64000,architecture:{input_modalities:["text"],output_modalities:["text"]},pricing:{prompt:"0.000001",completion:"0.000004"}};
test("only listed, priced text models with bounded charges enter the paid catalog",()=>{
 assert.deepEqual(premiumCatalog([model],[]),[]);
 assert.equal(premiumCatalog([model],[model.id])[0].completion,0.000004);
 for(const extra of [{active:false},{pricing:{...model.pricing,image:0.01}},{pricing:{...model.pricing,input_cache_write:0.1}},{pricing:{...model.pricing,completion:null}}])
  assert.equal(premiumCatalog([{...model,...extra}],[model.id]).length,0);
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
