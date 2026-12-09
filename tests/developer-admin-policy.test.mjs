import test from "node:test";
import assert from "node:assert/strict";
import {parseDeveloperGrant,previewAdministrativeAction} from "../lib/core/developer-admin-policy.ts";
test("only explicit bounded owner grant durations are accepted",()=>{
 assert.deepEqual(parseDeveloperGrant({enabled:true}),{enabled:true,minutes:15});
 assert.deepEqual(parseDeveloperGrant({enabled:true,minutes:1440}),{enabled:true,minutes:1440});
 assert.deepEqual(parseDeveloperGrant({enabled:false}),{enabled:false,minutes:15});
 for(const bad of [{enabled:true,minutes:1441},{enabled:true,minutes:-1},{enabled:false,minutes:15},{enabled:true,role:"owner"},{enabled:"true"},null,[]])assert.equal(parseDeveloperGrant(bad),null);
});
test("destructive and financial previews are inert, validated, and reject administrators",()=>{
 const userId="00000000-0000-4000-8000-000000000001",admin="00000000-0000-4000-8000-000000000002";
 const isAdmin=id=>id===admin;
 for(const input of [{action:"delete_user",userId},{action:"adjust_credit",userId,deltaMicrousd:500000},{action:"pause_payments"},{action:"resume_payments"}]){
  const r=previewAdministrativeAction(input,isAdmin);
  assert.equal(r.changesApplied,false);assert.equal(r.executionAvailable,false);assert.equal(r.ownerReviewRequired,true);
 }
 for(const input of [{action:"delete_user",userId:admin},{action:"delete_user",userId:"*"},{action:"delete_user",userId,confirm:true},{action:"adjust_credit",userId,deltaMicrousd:1e9},{action:"adjust_credit",userId,deltaMicrousd:0},{action:"adjust_credit",userId,deltaMicrousd:1.5},{action:"pause_payments",approved:true},{action:"execute_sql"}])assert.equal(previewAdministrativeAction(input,isAdmin),null);
});
