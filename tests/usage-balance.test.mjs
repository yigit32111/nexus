import test from "node:test";
import assert from "node:assert/strict";
import {usageBalance,creditText,canSelectPaidModel} from "../lib/core/usage-balance.ts";
import {subscriptionChatBudget} from "../lib/core/chat-spending.ts";
const accountId="a";
const plan={accountId,plan:"free",hasExtraCredits:true};
const wallet={pro:false,monthly:0,extra:1,pending:0};
test("the last Free microdollar locks paid selection and server spending even with a stale catalog",()=>{
 for(const extra of [1,0]){
  const w={...wallet,extra};
  const balance=usageBalance({accountId,wallet:w},"a");
  assert.equal(canSelectPaidModel("a",plan,balance),extra>0);
  assert.equal(subscriptionChatBudget(100000,w,true),extra);
  assert.equal(canSelectPaidModel("b",plan,balance),false);
 }
 assert.equal(canSelectPaidModel("a",plan,null),false);
 assert.equal(creditText(1,"tr"),"0,000001");
});
test("monthly credit, extra and holds are separate and Pro survives extra depletion",()=>{
 const data={accountId,wallet:{pro:true,monthlyAllowance:2000000,monthly:1300000,extra:500000,pending:200000}};
 const b=usageBalance(data,"a");
 assert.equal(b.total,1800000);
 assert.equal(b.monthlyAllowance,2000000);
 assert.equal(creditText(b.total,"tr"),"1,80");
 assert.equal(canSelectPaidModel("a",{...plan,plan:"pro",hasExtraCredits:false},{...b,extra:0}),true);
 assert.equal(usageBalance(data,"b"),null);
 for(const extra of [-1,"1",undefined,Infinity,2.1])assert.equal(usageBalance({accountId,wallet:{...wallet,extra}},"a"),null);
});
