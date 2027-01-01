import test from "node:test";
import assert from "node:assert/strict";
import {publicWallet,usageBalance,percentText,canSelectPaidModel} from "../lib/core/usage-balance.ts";
import {subscriptionChatBudget} from "../lib/core/chat-spending.ts";
const accountId="a";
const plan={accountId,plan:"free",hasExtraCredits:true};
const limits={five:98.3,day:99,week:99.9,fiveTokens:200,fiveMax:245760,weekMax:4300800,input:300,output:100,paidFive:75,paidWeek:98,month:99.5,pack:null};
test("the last Free microdollar locks paid selection and server spending even with a stale catalog",()=>{
 for(const extra of [1,0]){
  const w={pro:false,monthly:0,extra,pending:0};
  const balance=usageBalance({accountId,wallet:publicWallet(w)},"a");
  assert.equal(canSelectPaidModel("a",plan,balance),extra>0);
  assert.equal(subscriptionChatBudget(100000,w,true),extra);
  assert.equal(canSelectPaidModel("b",plan,balance),false);
 }
 assert.equal(canSelectPaidModel("a",plan,null),false);
});
test("percentage response excludes internal balances and rejects cross-account or malformed data",()=>{
 const raw={pro:true,monthlyAllowance:2000000,monthly:1990000,extra:0,pending:10000,spendable:30000,limits:{...limits,dailyCap:150}};
 const wallet=publicWallet(raw);
 assert.deepEqual(wallet,{pro:true,hasExtra:false,pending:true,owner:false,limits});
 const b=usageBalance({accountId,wallet},"a");
 assert.deepEqual(b.limits,limits);
 assert.equal(canSelectPaidModel("a",{...plan,plan:"pro",hasExtraCredits:false},b),true);
 assert.equal(usageBalance({accountId,wallet},"b"),null);
 assert.equal(usageBalance({accountId,wallet:raw},"a"),null);
 for(const extra of [-1,"1",undefined,Infinity,2.1])assert.equal(publicWallet({...raw,extra}),null);
 for(const five of [-1,101,NaN,Infinity,"100"])assert.equal(publicWallet({...raw,limits:{...limits,five}}).limits,null);
 assert.equal(percentText(98.3),"%98,3");
 assert.equal(percentText(0.1,true),"0.1%");
 assert.equal(percentText(null),"—");
});
test("short limits bound model output quotes before authorization without auto-spending packs",()=>{
 const w={pro:true,monthly:100000,extra:80000,spendable:30000};
 assert.equal(subscriptionChatBudget(400000,w,true),30000);
 assert.equal(subscriptionChatBudget(400000,{...w,spendable:0},true),0);
 assert.equal(subscriptionChatBudget(400000,{...w,spendable:100000},true),180000);
 assert.equal(subscriptionChatBudget(400000,{...w,spendable:100001}),0);
});
test("small token debits and independent partial refill times survive the public response",()=>{
 const times={nextFive:"2027-01-01T20:00:00+00:00",nextWeek:"2027-01-07T12:00:00+00:00"};
 const wallet=publicWallet({pro:false,extra:0,pending:0,limits:{...limits,...times,five:98.37,week:99.93}});
 const w=usageBalance({accountId,wallet},accountId).limits;
 assert.equal(percentText(w.five),"%98,37");
 assert.equal(percentText(w.week,true),"99.93%");
 assert.equal(w.nextFive,times.nextFive);
 assert.equal(w.nextWeek,times.nextWeek);
 assert.equal(usageBalance({accountId,wallet:{...wallet,limits:{...w,nextWeek:"invalid"}}},accountId).limits.nextWeek,undefined);
});
