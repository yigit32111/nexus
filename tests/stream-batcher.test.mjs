import test from "node:test";
import assert from "node:assert/strict";
import {createStreamBatcher} from "../lib/core/stream-batcher.ts";
function clock(){
 let next=0;const tasks=new Map();
 return {schedule(fn,ms){assert.equal(ms,50);tasks.set(++next,fn);return next;},cancel(id){tasks.delete(id);},tick(){const callbacks=[...tasks.values()];tasks.clear();callbacks.forEach(fn=>fn());},size(){return tasks.size;}};
}
test("first update is immediate, burst uses one scheduled render and retains complete text",()=>{
 const c=clock(),seen=[];let text="";
 const b=createStreamBatcher(()=>seen.push(text),50,c.schedule,c.cancel);
 text+="A";b.push();assert.deepEqual(seen,["A"]);
 for(let i=0;i<100;i++){text+="x";b.push();}
 assert.equal(c.size(),1);assert.equal(seen.length,1);
 c.tick();assert.equal(seen.length,2);assert.equal(seen[1],text);
});
test("abort flush preserves last received chunk and cancels scheduled update",()=>{
 const c=clock(),seen=[];let text="a";
 const b=createStreamBatcher(()=>seen.push(text),50,c.schedule,c.cancel);
 b.push();text="ab";b.push();b.flush();b.cancel();c.tick();
 assert.deepEqual(seen,["a","ab"]);assert.equal(c.size(),0);
});
test("completion cancellation prevents stale updates from overwriting final state",()=>{
 const c=clock();let renders=0;
 const b=createStreamBatcher(()=>renders++,50,c.schedule,c.cancel);
 b.push();b.push();b.cancel();b.push();b.flush();c.tick();
 assert.equal(renders,1);assert.equal(c.size(),0);
});
test("separate streams keep scheduling and finalization isolated",()=>{
 const c=clock();let a=0,z=0;
 const first=createStreamBatcher(()=>a++,50,c.schedule,c.cancel);
 const second=createStreamBatcher(()=>z++,50,c.schedule,c.cancel);
 first.push();first.push();second.push();second.push();
 first.cancel();c.tick();assert.equal(a,1);assert.equal(z,2);
});
