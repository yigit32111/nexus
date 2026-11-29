import test from "node:test";
import assert from "node:assert/strict";
import {completionTokenLimit,providerRateScope,completionNotice} from "../lib/core/chat-profiles.ts";
test("web research avoids concise mode's 512 token cap",()=>{
 assert.equal(completionTokenLimit("fast","concise",false),512);
 assert.equal(completionTokenLimit("fast","concise",true),2048);
 assert.equal(completionTokenLimit("balanced","concise",true),4096);
});
test("classify only documented upstream and account rate-limit metadata",()=>{
 const wrap=limit_source=>({error:{metadata:{limit_source}}});
 assert.equal(providerRateScope(wrap("upstream_provider_shared_pool")),"model");
 assert.equal(providerRateScope(wrap("openrouter_free_tier_per_minute")),"account");
 assert.equal(providerRateScope(wrap("openrouter_free_tier_per_day")),"account");
 assert.equal(providerRateScope({error:{message:"unverified claim"}}),"unknown");
 assert.equal(providerRateScope(null),"unknown");
});
test("incomplete replies are labelled without starting another paid request",()=>{
 assert.match(completionNotice("length"),/kesildi/);
 assert.equal(completionNotice("stop"),undefined);
 assert.match(completionNotice("error"),/tamamlanamadı/);
});
