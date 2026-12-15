import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {PYTHON_FRAME_SCRIPT,pythonSandboxPolicy} from "../lib/workspace/python-sandbox.ts";
function fixture(){
 const events=new Map(),messages=[],revoked=[],workers=[],timers=new Map();
 const parent={postMessage(data,origin){messages.push({data,origin});}};
 class Worker{constructor(url){this.url=url;workers.push(this);}postMessage(data){this.input=data;}terminate(){this.terminated=true;}}
 let seq=0;
 const context={parent,Worker,Blob,Uint8Array,URL:{createObjectURL:()=>"blob:null/worker",revokeObjectURL:url=>revoked.push(url)},addEventListener:(name,fn)=>events.set(name,fn),setTimeout:(fn)=>{timers.set(++seq,fn);return seq;},clearTimeout:id=>timers.delete(id)};
 vm.runInNewContext(PYTHON_FRAME_SCRIPT,context);
 const dispatch=(data,source=parent,origin="https://example.test")=>events.get("message")({data,source,origin});
 const run={type:"nexus-python-run",id:"job",source:"print(42)",stdin:"",packages:[]};
 return {events,messages,revoked,workers,timers,dispatch,run};
}
test("readiness probes accept only the actual parent and do not start a worker",()=>{
 const f=fixture();const ping={type:"nexus-python-ping",id:"job"};
 f.dispatch(ping,{});f.dispatch(ping,undefined,"null");assert.equal(f.messages.length,0);
 f.dispatch(ping);assert.equal(f.messages[0].data.type,"frame-ready");assert.equal(f.workers.length,0);
 f.dispatch(f.run);f.dispatch(f.run);assert.equal(f.workers.length,1);
});
test("worker Blob URL survives runtime initialization and is cleaned up after the result",()=>{
 const f=fixture();f.dispatch(f.run);const w=f.workers[0];assert.equal(f.revoked.length,0);
 w.onmessage({data:{type:"loading",stage:"interpreter"}});assert.equal(f.revoked.length,0);
 w.onmessage({data:{type:"ready"}});assert.equal(f.timers.size,1);assert.equal(f.revoked.length,0);
 w.onmessage({data:{type:"result",ok:true,text:"42",truncated:false}});
 assert.equal(f.messages.at(-1).data.type,"result");assert.equal(f.revoked.length,1);assert.equal(w.terminated,true);
});
test("timeout, message error and pagehide terminate the worker and revoke once",()=>{
 for(const end of ["timeout","messageerror","pagehide"]){
  const f=fixture();f.dispatch(f.run);const w=f.workers[0];
  if(end==="timeout")[...f.timers.values()][0]();else if(end==="messageerror")w.onmessageerror();else f.events.get("pagehide")();
  assert.equal(w.terminated,true);assert.equal(f.revoked.length,1);
  f.events.get("pagehide")();assert.equal(f.revoked.length,1);
 }
});
test("sandbox retains opaque origin and restricted network policy",()=>{
 const p=pythonSandboxPolicy();
 assert.match(p,/sandbox allow-scripts/);assert.doesNotMatch(p,/allow-same-origin/);
 assert.match(p,/connect-src https:\/\/cdn\.jsdelivr\.net\/pyodide\/v0\.29\.3\/full\//);
 assert.match(p,/worker-src blob:/);
});

test("execution timeout terminates an initialized worker without accepting a late result",()=>{
 const f=fixture();f.dispatch(f.run);const w=f.workers[0];w.onmessage({data:{type:"ready"}});[...f.timers.values()][0]();assert.equal(w.terminated,true);assert.equal(f.messages.at(-1).data.stage,"execution-timeout");const n=f.messages.length;w.onmessage({data:{type:"result",ok:true,text:"late",truncated:false}});assert.equal(f.messages.length,n);
});
