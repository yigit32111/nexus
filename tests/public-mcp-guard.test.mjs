import test from "node:test";
import assert from "node:assert/strict";
import {publicMcpOriginAllowed,createPublicMcpGate} from "../lib/core/public-mcp-guard.ts";
test("public MCP retains originless clients and only exact configured HTTPS origin",()=>{
 assert.equal(publicMcpOriginAllowed(null),true);
 assert.equal(publicMcpOriginAllowed("https://nexus-ifn5.onrender.com"),true);
 assert.equal(publicMcpOriginAllowed("https://nexus.example","https://nexus.example"),true);
 for(const [origin,config] of [["null",undefined],["https://other.example",undefined],["https://nexus.example","https://nexus.example/"],["http://nexus.example","http://nexus.example"],["https://nexus.example","https://name@nexus.example"],["https://nexus.example","https://nexus.example/path"]])assert.equal(publicMcpOriginAllowed(origin,config),false);
});
test("public MCP caps in-flight requests and release is idempotent",()=>{
 const gate=createPublicMcpGate(10,2,1000);
 const a=gate.acquire(0),b=gate.acquire(0);
 assert.ok(a.ok&&b.ok);
 assert.deepEqual(gate.acquire(0),{ok:false,retryAfter:1});
 a.release();a.release();
 const c=gate.acquire(0);assert.ok(c.ok);
 assert.equal(gate.acquire(0).ok,false);
 b.release();c.release();
});
test("public MCP caps total requests until the next window",()=>{
 const gate=createPublicMcpGate(2,8,60000);
 for(let i=0;i<2;i++){const a=gate.acquire(1000);assert.ok(a.ok);a.release();}
 assert.deepEqual(gate.acquire(60999),{ok:false,retryAfter:60});
 const next=gate.acquire(61000);assert.ok(next.ok);next.release();
});
