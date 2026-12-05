import test from "node:test";
import assert from "node:assert/strict";
import {createHistoryRefreshGate,HISTORY_REFRESH_MIN_GAP_MS,HISTORY_REFRESH_INTERVAL_MS} from "../lib/chat/history-refresh.ts";
test("focus and visibility bursts cannot trigger overlapping or immediate repeat refresh",()=>{
 const gate=createHistoryRefreshGate();
 assert.equal(gate.begin(0,true),true);
 assert.equal(gate.begin(100,true),false);
 gate.finish();
 assert.equal(gate.begin(HISTORY_REFRESH_MIN_GAP_MS-1,true),false);
 assert.equal(gate.begin(HISTORY_REFRESH_MIN_GAP_MS,true),true);
 gate.finish();
 assert.equal(gate.begin(HISTORY_REFRESH_INTERVAL_MS,true),true);
});
test("hidden, busy or aborted refresh skips do not consume the next eligible attempt",()=>{
 const gate=createHistoryRefreshGate();
 assert.equal(gate.begin(100,false),false);
 assert.equal(gate.begin(101,true),true);
 gate.finish();
 assert.equal(gate.begin(10000,false),false);
 assert.equal(gate.begin(10001,true),true);
});
test("long in-flight refresh cannot overlap after cooldown and invalid clocks are ignored",()=>{
 const gate=createHistoryRefreshGate();
 assert.equal(gate.begin(NaN,true),false);
 assert.equal(gate.begin(0,true),true);
 assert.equal(gate.begin(60000,true),false);
 gate.finish();
 assert.equal(gate.begin(60001,true),true);
});
