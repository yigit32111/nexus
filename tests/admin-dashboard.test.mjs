import test from "node:test";
import assert from "node:assert/strict";
import {accountSummary, adminView, dailySummary} from "../lib/core/admin-dashboard.ts";

test("additional admins can read usage but cannot open any owner view by URL",()=>{
  for(const view of ["overview","cost","limits"])assert.equal(adminView(view,false),view);
  assert.equal(adminView(undefined,false),"overview");
  for(const view of ["operations","providers","knowledge","settings","performance"]){
    assert.equal(adminView(view,false),null);
    assert.equal(adminView(view,true),view==="performance"?"operations":view);
  }
  for(const invalid of ["constructor","commercial-readiness","images","toString",["overview","providers"]]){
    assert.equal(adminView(invalid,true),null);
  }
});

test("overview counts keep large token totals and never present missing data as zero",()=>{
  assert.deepEqual(accountSummary({online:4,pro:20,free:80,tokens:"9007199254740993"}),
    {total:100n,paid:20n,other:80n,online:4n,tokens:9007199254740993n});
  for(const bad of [null,{}, {online:4,free:5,pro:-1,tokens:2},{online:1,free:0,pro:0,tokens:"unknown"}]){
    assert.equal(accountSummary(bad),null);
  }
});

test("only a complete UTC usage snapshot reports remaining requests",()=>{
  const cfg={global_requests:100,global_budget_microusd:3000000,user_requests:25,user_budget_microusd:7000};
  const row={images:2,requests:30,reserved_microusd:"18000"};
  const summary=dailySummary(cfg,[row,row],2);
  assert.equal(summary.remaining,40n);
  assert.equal(summary.reserved,36000n);
  assert.equal(summary.images,4n);
  for(const count of [null,3])assert.equal(dailySummary(cfg,[row],count).remaining,null);
  assert.equal(dailySummary(cfg,[{...row,requests:110}],1).remaining,0n);
  assert.equal(dailySummary(cfg,[],0).remaining,100n);
  assert.equal(dailySummary(cfg,null,0),null);
  assert.equal(dailySummary(null,[row],1),null);
  assert.equal(dailySummary(cfg,[{...row,requests:null}],1),null);
});
