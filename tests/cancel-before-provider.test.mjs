import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {settleKnownCost} from "../lib/core/credit-settlement.ts";
const route=readFileSync(new URL("../app/api/chat/route.ts",import.meta.url),"utf8");
test("cancelled paid completion never dispatches after confirmed reservation",()=>{
 const complete=route.slice(route.indexOf("async function complete(route:"),route.indexOf("const cacheEligible="));
 const pre=complete.indexOf('if(req.signal.aborted)throw new Error("CORE_CANCELLED_BEFORE_DISPATCH")');
 const reserve=complete.indexOf("await reserveCompletion(");
 const confirmed=complete.indexOf("if(!reserved)return null;");
 const cancel=complete.indexOf("if(req.signal.aborted){",confirmed);
 const settle=complete.indexOf("if(paidChoice)await settle(0);",cancel);
 const stop=complete.indexOf('throw new Error("CORE_CANCELLED_BEFORE_DISPATCH")',settle);
 const dispatch=complete.indexOf("await requestProviderCompletion(");
 assert.ok(pre>=0&&reserve>pre&&confirmed>reserve&&cancel>confirmed&&settle>cancel&&stop>settle&&dispatch>stop);
 assert.match(route,/if\(error\?\.message==="CORE_CANCELLED_BEFORE_DISPATCH"\)return fail\("İstek iptal edildi\.",499\)/);
});
test("confirmed zero cost can settle but unknown provider cost cannot",async()=>{
 const calls=[];
 const rpc=async(cost)=>{calls.push(cost);return {error:null};};
 assert.equal(await settleKnownCost(undefined,rpc),"unknown_cost");
 assert.deepEqual(calls,[]);
 assert.equal(await settleKnownCost(0,rpc),"settled");
 assert.deepEqual(calls,[0]);
});
