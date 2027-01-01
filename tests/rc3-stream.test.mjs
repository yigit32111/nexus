import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {persistStreamEffects} from "../lib/chat/stream-finalization.ts";

test("SSE independent persistence starts together and waits for all writes",async()=>{
 const started=[],finished=[];
 const work=async name=>{started.push(name);await new Promise(resolve=>setImmediate(resolve));finished.push(name)};
 const pending=persistStreamEffects({cache:()=>work("cache"),health:()=>work("health"),usage:()=>work("usage")});
 assert.deepEqual(started,["cache","health","usage"]);
 await pending;
 assert.equal(finished.length,3);
});
test("SSE settlement precedes persistence, visible TTFT follows evidence review",()=>{
 const s=readFileSync(new URL("../lib/chat/server/response.ts",import.meta.url),"utf8");
 const i=s.indexOf("const settlement=paidChoice?await settle");
 const j=s.indexOf("const text=correction??reviewed(fullReply)",i);
 const k=s.indexOf("firstTokenMs=Date.now()-requestStarted",j);
 const end=s.indexOf("await persistStreamEffects(",k);
 assert.ok(i>0&&j>i&&k>j&&end>k);
 assert.match(s.slice(k,end),/emitContent\(text\)/);
 assert.match(s,/const emitContent=[\s\S]*?type:"content",text[\s\S]*?if\(!clientCancelled\)observation.content\(text\)/);
});
