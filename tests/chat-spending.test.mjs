import test from "node:test";
import assert from "node:assert/strict";
import {normalizeChatSpendingPreference,accountBudgetChoiceConfirmed,subscriptionChatBudget,paidChatUsesModelCapacity} from "../lib/core/chat-spending.ts";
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

test("subscription routing is bounded by the existing verified wallet, daily budget and reservation policy",()=>{
 const pro={pro:true,monthly:2_000_000,extra:1_500_000};
 const plus={pro:true,monthly:5_000_000,extra:1_500_000};
 assert.equal(subscriptionChatBudget(5_000_000,pro),2_000_000);
 assert.equal(subscriptionChatBudget(5_000_000,plus),5_000_000);
 assert.equal(subscriptionChatBudget(400_000,plus),400_000);
 assert.equal(subscriptionChatBudget(5_000_000,{...pro,monthly:92_000}),92_000);
 assert.equal(subscriptionChatBudget(5_000_000,{...pro,monthly:0}),0);
 assert.equal(subscriptionChatBudget(5_000_000,pro,true),3_500_000);
 assert.equal(subscriptionChatBudget(10_000_000,plus,true),5_000_000);
 assert.equal(subscriptionChatBudget(5_000_000,{...pro,pro:false}),0);
 for(const invalid of [null,{},undefined,{pro:true,monthly:-1},{pro:true,monthly:"2000000"},{pro:true,monthly:Infinity}]){
  assert.equal(subscriptionChatBudget(5_000_000,invalid),0);
 }
 assert.equal(subscriptionChatBudget(5_000_000,{...pro,extra:undefined},true),0);
 assert.equal(subscriptionChatBudget(5_000_000,{...pro,extra:undefined}),2_000_000);
 for(const bad of [undefined,null,NaN,Infinity,-1,1.5,"5000000"])assert.equal(subscriptionChatBudget(bad,plus),0);
});
test("eligible paid chat uses catalog capacity independent of style, not Free or Live",()=>{
 for(const paid of [true,false])for(const live of [true,false])for(const subscription of [true,false])for(const approved of [true,false]){
  assert.equal(paidChatUsesModelCapacity(paid,live,subscription,approved),paid&&!live&&(subscription||approved));
 }
});

test("Free can spend only opted-in extra credit within the remaining daily budget",()=>{
 const free={pro:false,monthly:0,extra:1500000};
 assert.equal(subscriptionChatBudget(5000000,free),0);
 assert.equal(subscriptionChatBudget(5000000,free,true),1500000);
 assert.equal(subscriptionChatBudget(400000,free,true),400000);
 for(const extra of [0,-1,Infinity,"5",null])assert.equal(subscriptionChatBudget(5000000,{...free,extra},true),0);
 assert.equal(subscriptionChatBudget(5000000,{...free,monthly:5},true),0);
});
