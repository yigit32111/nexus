import test from "node:test";
import assert from "node:assert/strict";
import {waitForAdvisoryRefresh} from "../lib/core/advisory-refresh.ts";
test("advisory refresh returns on completion or failure",async()=>{
 let completed=false;
 await waitForAdvisoryRefresh(async()=>{completed=true;},250);
 assert.equal(completed,true);
 await waitForAdvisoryRefresh(async()=>{throw Error("offline");},250);
});
test("slow refresh does not hold routing until telemetry finishes",async()=>{
 let finish;let completed=false;
 const slow=new Promise(resolve=>{finish=resolve});
 await waitForAdvisoryRefresh(()=>slow.then(()=>{completed=true;}),5);
 assert.equal(completed,false);
 finish();await slow;
});
test("invalid advisory budget does not start refresh",async()=>{
 let calls=0;await waitForAdvisoryRefresh(async()=>{calls++;},NaN);
 assert.equal(calls,0);
});