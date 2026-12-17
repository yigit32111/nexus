import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {PYTHON_FRAME_SCRIPT,PYTHON_WORKER_SOURCE,pythonSandboxPolicy} from "../lib/workspace/python-sandbox.ts";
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

test("user Python fetch rejects off-policy URLs before the native browser request",async()=>{
 const calls=[],messages=[];
 const context={URL,Request,Uint8Array,location:{href:"blob:null/test"},postMessage:m=>messages.push(m),
  fetch:async(input)=>{calls.push(input);return "allowed";},importScripts(){}};
 context.self=context;
 context.loadPyodide=async()=>({setStdin(){},async runPythonAsync(){
  for(const value of ["https://example.test/api/status","http://127.0.0.1:3000/api/status","https://cdn.jsdelivr.net/other/path","https://cdn.jsdelivr.net.example.test/pyodide/v0.29.3/full/a","https://cdn.jsdelivr.net/pyodide/v0.29.3/full/../other","https://cdn.jsdelivr.net/pyodide/v0.29.3/fullness/a",new Request("https://example.test")]){
   await assert.rejects(context.fetch(value),/Python network request blocked/);
  }
  assert.equal(calls.length,0);
  assert.equal(await context.fetch("https://cdn.jsdelivr.net/pyodide/v0.29.3/full/package.json"),"allowed");
  assert.equal(await context.fetch(new Request("https://cdn.jsdelivr.net/pyodide/v0.29.3/full/pyodide.asm.wasm")),"allowed");
 }});
 vm.runInNewContext(PYTHON_WORKER_SOURCE,context);
 await context.onmessage({data:{source:"print(1)",stdin:"",packages:[]}});
 assert.equal(messages.at(-1).type,"result");
 assert.equal(messages.at(-1).ok,true,messages.at(-1).text);
 assert.equal(calls.length,2);
});

test("selected plotting and data packages initialize before ready without executing user code",async()=>{
 const events=[];
 const context={URL,Request,Uint8Array,location:{href:"blob:null/test"},postMessage:m=>events.push(m.type==="loading"?m.stage:m.type),fetch:async()=>{},importScripts(){}};
 context.self=context;
 context.loadPyodide=async()=>({
  async loadPackage(packages){assert.deepEqual(Array.from(packages),["numpy","pandas","matplotlib"]);events.push("loaded");},
  runPython(source){if(source.includes("__import__('numpy')"))events.push("numpy");else if(source.includes("__import__('pandas')"))events.push("pandas");else if(source.includes("__import__('matplotlib.pyplot')"))events.push("pyplot");else events.push("capture");},
  setStdin(){},async runPythonAsync(source){assert.equal(source,"print(42)");events.push("user-code");},FS:{readFile(){throw Error("no plot")}}
 });
 vm.runInNewContext(PYTHON_WORKER_SOURCE,context);
 await context.onmessage({data:{source:"print(42)",stdin:"",packages:["numpy","pandas","matplotlib"]}});
 assert.deepEqual(events,["interpreter","packages","loaded","numpy","pandas","pyplot","ready","user-code","capture","result"]);
});
