import test from "node:test";
import assert from "node:assert/strict";
import {accountJson} from "../lib/core/account-http.ts";
test("account JSON responses are private, uncached and same-origin for success and errors",async()=>{
 for(const status of [200,401,502,503]){
  const body=status===200?{accountId:"fixture",plan:"free"}:{error:"fixture"};
  const response=accountJson(body,status);
  assert.equal(response.status,status);
  assert.equal(response.headers.get("cache-control"),"private, no-store");
  assert.equal(response.headers.get("cross-origin-resource-policy"),"same-origin");
  assert.match(response.headers.get("content-type"),/application\/json/);
  assert.deepEqual(await response.json(),body);
 }
});
