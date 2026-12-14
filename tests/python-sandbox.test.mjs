import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {PYTHON_CDN,PYTHON_FRAME_SCRIPT,pythonSandboxHtml,pythonSandboxPolicy} from "../lib/workspace/python-sandbox.ts";
import {runPython,PYTHON_MAX_SOURCE} from "../lib/workspace/python-lab.ts";
import {routeWorkRequest} from "../lib/workspace/work-intent.ts";
test("Python sandbox uses an opaque origin and a pinned CDN only",()=>{
 const policy=pythonSandboxPolicy();
 assert.ok(policy.includes("sandbox allow-scripts"));
 assert.ok(!policy.includes("allow-same-origin"));
 assert.ok(policy.includes("connect-src "+PYTHON_CDN+";"));
 assert.ok(!policy.includes("connect-src 'self'"));
 assert.ok(policy.includes("frame-src 'none'"));
 assert.ok(policy.includes("frame-ancestors 'self'"));
 assert.ok(!policy.includes("'unsafe-inline'")&&!policy.includes("'unsafe-eval'"));
 const hash=createHash("sha256").update(PYTHON_FRAME_SCRIPT).digest("base64");
 assert.ok(policy.includes("'sha256-"+hash+"'"));
 assert.ok(pythonSandboxHtml().includes("<script>"+PYTHON_FRAME_SCRIPT+"</script>"));
});
test("Python routing is distinct from the numeric interpreter",()=>{
 assert.equal(routeWorkRequest("Python kodu çalıştır").language,"python");
 assert.equal(routeWorkRequest("Sayısal kod çalıştır").language,"numeric");
 const fence=String.fromCharCode(96).repeat(3);
 const intent=routeWorkRequest("Python kodunu çalıştır:\n"+fence+"python\nimport math\nprint(math.sqrt(81))\n"+fence);
 assert.equal(intent.language,"python");
 assert.equal(intent.code,"import math\nprint(math.sqrt(81))");
});
test("invalid inputs and cancelled executions do not initialize a frame",async()=>{
 const controller=new AbortController();
 assert.deepEqual(await runPython("x".repeat(PYTHON_MAX_SOURCE+1),"",[],controller.signal),{ok:false,reason:"limit"});
 assert.deepEqual(await runPython("print(1)","",["invalid"],controller.signal),{ok:false,reason:"limit"});
 controller.abort();
 assert.deepEqual(await runPython("print(1)","",[],controller.signal),{ok:false,reason:"stopped"});
});
