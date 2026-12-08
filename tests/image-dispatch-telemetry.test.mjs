import test from "node:test";
import assert from "node:assert/strict";
import {imageDispatchEvent,imageDispatchReason} from "../lib/providers/image-dispatch-telemetry.ts";
test("image dispatch telemetry uses fixed categories without prompt, credentials or account identifiers",()=>{
 assert.deepEqual(imageDispatchEvent("success","persisted"),{tool_intent:"image",tool_dispatch_result:"success",image_dispatch_reason:"persisted"});
 assert.deepEqual(imageDispatchEvent("blocked","wrong_endpoint"),{tool_intent:"image",tool_dispatch_result:"blocked",image_dispatch_reason:"wrong_endpoint"});
 assert.equal(imageDispatchReason("provider_timeout"),"provider_timeout");
 for(const unknown of [null,{},"some private upstream payload","sk-secret","Bana elinde muz tutan maymun üret"])assert.equal(imageDispatchReason(unknown),"unknown_failure");
});
