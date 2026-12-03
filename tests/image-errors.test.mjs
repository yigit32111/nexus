import test from "node:test";
import assert from "node:assert/strict";
import {imageProviderError,imageErrorMessage,imageException} from "../lib/providers/image-errors.ts";
test("image errors distinguish app quota from provider quota and balance",()=>{
 assert.equal(imageProviderError(429),"provider_rate_limited");
 assert.equal(imageProviderError(402),"provider_credit");
 assert.equal(imageProviderError(400),"provider_rejected");
 assert.notEqual(imageErrorMessage("rate_limited",429),imageErrorMessage("provider_rate_limited",429));
 assert.notEqual(imageErrorMessage("budget_unavailable",402),imageErrorMessage("provider_credit",402));
});
test("image exceptions are bounded and never expose raw upstream data",()=>{
 assert.deepEqual(imageException(new DOMException("sensitive","TimeoutError"),false),{code:"provider_timeout",status:504});
 assert.deepEqual(imageException(new SyntaxError("sensitive"),false),{code:"invalid_response",status:502});
 assert.deepEqual(imageException(new Error("sensitive"),false),{code:"provider_unavailable",status:503});
 assert.deepEqual(imageException(new Error("sensitive"),true),{code:"cancelled",status:499});
 assert.doesNotMatch(imageErrorMessage("sensitive",502),/sensitive/);
});
