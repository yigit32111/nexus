import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {commercialChecks,commercialSummary} from "../lib/billing/commercial-readiness.ts";
const input={configured:true,envMode:"live",dbMode:"live",paidEnabled:true,premiumCount:100,budget:500000,pendingCount:0,staleCount:0,subscriptions:0,corePending:0,giftPending:0,creditPending:0,correlationReadable:true,correlationEnabled:true};
const check=(x,id)=>commercialChecks(x).find(c=>c.id===id);
test("configured environment is not equivalent to a verified commercial launch",()=>{
 const report=commercialChecks(input);
 assert.deepEqual(commercialSummary(report),{pass:7,blocked:0,unknown:0,review:4,total:11});
 assert.equal(check(input,"payment-e2e").state,"review");
 assert.equal(check(input,"merchant-review").state,"review");
 assert.equal(check(input,"support-review").state,"review");
});
test("missing, test and mismatched configuration are clearly distinguished",()=>{
 assert.equal(check({...input,configured:false},"configuration").state,"blocked");
 assert.equal(check({...input,envMode:"test"},"mode").state,"blocked");
 assert.equal(check({...input,dbMode:"test"},"binding").state,"blocked");
 assert.equal(check({...input,dbMode:null},"binding").state,"review");
 assert.equal(check({...input,dbMode:undefined},"binding").state,"unknown");
});
test("missing data, zero quota and old pending costs never masquerade as verified",()=>{
 assert.equal(check({...input,premiumCount:null},"models").state,"unknown");
 assert.equal(check({...input,premiumCount:0},"models").state,"blocked");
 assert.equal(check({...input,paidEnabled:false},"quota").state,"blocked");
 assert.equal(check({...input,budget:0},"quota").state,"blocked");
 assert.equal(check({...input,pendingCount:null},"settlement").state,"unknown");
 assert.equal(check({...input,pendingCount:1,staleCount:0},"settlement").state,"review");
 assert.equal(check({...input,pendingCount:1,staleCount:1},"settlement").state,"blocked");
});
test("commercial report is owner-only and read-only",()=>{
 const route=readFileSync(new URL("../app/api/admin/commercial-readiness/route.ts",import.meta.url),"utf8");
 const server=readFileSync(new URL("../lib/billing/commercial-readiness-server.ts",import.meta.url),"utf8");
 assert.match(route,/isCoreOwnerId\(user.id\)/);
 assert.match(route,/private, no-store/);
 assert.doesNotMatch(route,/export async function POST/);
 assert.match(server,/isCoreOwnerId\(owner\)/);
 assert.doesNotMatch(server,/\.(?:insert|update|upsert|delete|rpc)\(/);
 assert.match(server,/count:"exact",head:true/);
});

test("all ledger counts remain separate and a missing correlation table blocks readiness",()=>{
 assert.equal(check(input,"other-ledgers").state,"pass");
 assert.equal(check({...input,corePending:2},"other-ledgers").state,"review");
 assert.equal(check({...input,giftPending:null},"other-ledgers").state,"unknown");
 assert.equal(check({...input,correlationReadable:false},"provider-correlation").state,"blocked");
 assert.equal(check({...input,correlationReadable:null},"provider-correlation").state,"unknown");
 assert.equal(check({...input,correlationEnabled:false},"provider-correlation").state,"blocked");
 assert.equal(check(input,"provider-correlation").state,"review");
});

test("commercial database diagnostics are bounded and missing budget stays unknown",()=>{
 const server=readFileSync(new URL("../lib/billing/commercial-readiness-server.ts",import.meta.url),"utf8");
 for(const line of server.split("\n").filter(l=>l.includes("db.from(")))assert.match(line,/abortSignal\(AbortSignal.timeout\(2500\)\)/);
 assert.match(server,/user_budget_microusd!=null/);
});
