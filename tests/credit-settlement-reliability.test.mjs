import test from "node:test";
import assert from "node:assert/strict";
import {settleKnownCost,paidRejectionCost,knownMicroUsd} from "../lib/core/credit-settlement.ts";
test("known-cost retry replays exactly the same cost",async()=>{
 const calls=[];
 const result=await settleKnownCost(12500,async cost=>{calls.push(cost);if(calls.length===1)throw Error("lost response");if(calls.length===2)return {error:{code:"40001"}};return {error:null};});
 assert.equal(result,"settled");assert.deepEqual(calls,[12500,12500,12500]);
});
test("unknown cost never settles as zero",async()=>{
 for(const value of [undefined,null,NaN,-1,0.5,Infinity,1e12+1,"0"]){
  assert.equal(knownMicroUsd(value),false);
  assert.equal(await settleKnownCost(value,async()=>{throw Error("must not call")}),"unknown_cost");
 }
 assert.equal(await settleKnownCost(0,async cost=>{assert.equal(cost,0);return {error:null}}),"settled");
});
test("settlement conflict is not replayed",async()=>{
 let attempts=0;
 assert.equal(await settleKnownCost(100,async()=>{attempts++;return {error:{code:"P0001"}}}),"pending");
 assert.equal(attempts,1);
});
test("unavailable database has bounded retries",async()=>{
 let attempts=0;
 assert.equal(await settleKnownCost(100,async()=>{attempts++;throw Error("offline")}),"pending");
 assert.equal(attempts,3);
});
test("ambiguous upstream failures never assume zero cost",()=>{
 for(const status of [500,502,503,504,408,200])assert.equal(paidRejectionCost(status),undefined);
 for(const status of [400,401,402,403,404,422,429])assert.equal(paidRejectionCost(status),0);
});
