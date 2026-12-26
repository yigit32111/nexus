import assert from "node:assert/strict";
import test from "node:test";
import {createHistoryWriter,HISTORY_CHECKPOINT_MS} from "../lib/chat/history-writer.ts";

const rows=i=>[{id:"chat",messages:[{id:"reply",content:"chunk "+i}]}];
test("a long stream coalesces full snapshots, then synchronously persists its last chunk",()=>{
 const writes=[];
 const writer=createHistoryWriter(value=>writes.push(value),()=>true);
 const first=rows(0),last=rows(1000);
 writer.schedule(first,true);
 for(let i=1;i<1000;i++)writer.schedule(rows(i),true);
 assert.deepEqual(writes,[first]);
 writer.schedule(last,true);
 writer.schedule(last,false);
 writer.close();
 assert.deepEqual(writes,[first,last]);
});
test("timer is anchored at the start of a burst and visibility flushes do not repeat it",t=>{
 t.mock.timers.enable({apis:["setTimeout"]});
 const writes=[];
 const writer=createHistoryWriter(value=>writes.push(value),()=>true);
 writer.schedule(rows(1),true);writer.schedule(rows(2),true);
 t.mock.timers.tick(HISTORY_CHECKPOINT_MS-1);
 writer.schedule(rows(3),true);
 t.mock.timers.tick(1);
 assert.deepEqual(writes,[rows(1),rows(3)]);
 writer.schedule(rows(4),true);writer.flush();
 t.mock.timers.tick(HISTORY_CHECKPOINT_MS+1);
 writer.close();
 assert.deepEqual(writes,[rows(1),rows(3),rows(4)]);
});
test("pending writes cannot outlive an account switch and urgent conflict snapshots bypass timers",t=>{
 t.mock.timers.enable({apis:["setTimeout"]});
 const writes=[];
 let account="a";
 const writer=createHistoryWriter(value=>writes.push(value),()=>account==="a");
 writer.schedule(rows(1),true);writer.schedule(rows(2),true,true);
 writer.schedule(rows(3),true);
 account="b";
 writer.close();writer.schedule(rows(4),false);
 t.mock.timers.tick(HISTORY_CHECKPOINT_MS);
 assert.deepEqual(writes,[rows(1),rows(2)]);
});
