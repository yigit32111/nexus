import test from "node:test";
import assert from "node:assert/strict";
import {needsWork,workAllowed} from "../lib/core/work-access.ts";
import {canSelectPaidModel} from "../lib/core/usage-balance.ts";
test("Free credit enables paid chat only, never Work",()=>{
 const plan={plan:"free",accountId:"a",hasExtraCredits:true};
 assert.equal(canSelectPaidModel("a",plan,{accountId:"a",hasExtra:true}),true);
 assert.equal(workAllowed("a",plan),false);
 assert.equal(workAllowed("a",null),false);
 assert.equal(workAllowed("a",{...plan,plan:"pro"}),true);
 assert.equal(workAllowed("b",{...plan,plan:"pro"}),false);
});
test("plain chat remains available while Work requests require an entitlement",()=>{
 assert.equal(needsWork({preferences:{workspaceArea:"chat",webAccess:false},attachments:[],useExtra:true}),false);
 for(const body of [{preferences:{workspaceArea:"work"}},{attachments:[{}]},{projectId:"p"},{comparison:true},{preferences:{webAccess:true}},{preferences:{codeExecution:true}}])assert.equal(needsWork(body),true);
});
