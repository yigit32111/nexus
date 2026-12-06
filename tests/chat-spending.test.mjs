import test from "node:test";
import assert from "node:assert/strict";
import {normalizeChatSpendingPreference,accountBudgetChoiceConfirmed} from "../lib/core/chat-spending.ts";
test("account budget requires both explicit request choice and saved account choice",()=>{
 for(const requested of [undefined,null,false,true,"unlimited","capped","account_budget"]){
  for(const saved of [undefined,null,false,true,"unlimited","capped","account_budget"]){
   assert.equal(accountBudgetChoiceConfirmed(requested,saved),requested==="account_budget"&&saved==="account_budget");
  }
 }
 assert.equal(normalizeChatSpendingPreference("capped"),"capped");
 assert.equal(normalizeChatSpendingPreference("account_budget"),"account_budget");
 assert.equal(normalizeChatSpendingPreference({mode:"account_budget"}),undefined);
});
