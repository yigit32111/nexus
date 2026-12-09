import test from "node:test";
import assert from "node:assert/strict";
import {oncePerRequest} from "../lib/billing/request-read.ts";
test("parallel and later consumers share one request configuration read",async()=>{
 let reads=0;const read=oncePerRequest(async()=>{reads++;return "live";});
 assert.deepEqual(await Promise.all([read(),read()]),["live","live"]);
 assert.equal(await read(),"live");assert.equal(reads,1);
});
test("different requests never share environment or errors",async()=>{
 let reads=0;const first=oncePerRequest(async()=>{reads++;throw Error("database unavailable");});
 const second=oncePerRequest(async()=>{reads++;return null;});
 await assert.rejects(first(),/database unavailable/);
 await assert.rejects(first(),/database unavailable/);
 assert.equal(await second(),null);assert.equal(reads,2);
});
