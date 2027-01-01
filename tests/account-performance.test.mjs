import test from "node:test";
import assert from "node:assert/strict";
import {status,models,db,resetAccountFixture} from "./account-performance-fixture.mjs";

test("concurrent account endpoints share the limits and environment checks within each authenticated GET",async()=>{
  const reads=resetAccountFixture();
  const [s,m]=await Promise.all([status(),models()]);
  assert.equal(s.headers.get("cache-control"),"private, no-store");
  assert.equal(m.headers.get("cache-control"),"private, no-store");
  assert.equal((await s.json()).premiumEnabled,true);
  assert.equal((await m.json()).models[0].available,true);
  const count=name=>reads.filter(([table])=>table===name).length;
  assert.equal(count("nexus_billing_environment"),2);
  assert.equal(count("nexus_billing_balance"),2);
  assert.equal(count("nexus_gift_pro_status"),2);
  assert.equal(count("nexus_core_limits"),2);
  const next="00000000-0000-4000-8000-000000000043";
  db.user={id:next};
  assert.equal((await (await models()).json()).accountId,next);
  assert.equal(count("nexus_billing_environment"),3);
  assert.deepEqual(reads.filter(([name])=>name==="nexus_billing_balance").at(-1),["nexus_billing_balance",next]);
});

test("status can read gift limits while the wallet is pending but never answers early",async()=>{
  const wallet=Promise.withResolvers();
  const reads=resetAccountFixture({wait:table=>table==="nexus_billing_balance"?wallet.promise:undefined});
  let answered=false;
  const result=status().then(r=>{answered=true;return r;});
  await new Promise(resolve=>setImmediate(resolve));
  try {
    assert.ok(reads.some(([table,fields])=>table==="nexus_core_limits"&&fields.includes("user_budget_microusd")));
    assert.equal(answered,false);
  }finally{wallet.resolve();}
  assert.equal((await result).status,200);
});

test("anonymous, mismatched billing environment and inactive entitlements stay closed",async()=>{
  const reads=resetAccountFixture({gift:false,mode:"test"});
  db.user=null;
  for(const get of [models,status])assert.equal((await get()).status,401);
  assert.deepEqual(reads,[]);
  db.user={id:"00000000-0000-4000-8000-000000000044"};
  assert.equal((await (await status()).json()).premiumEnabled,false);
  assert.equal((await (await models()).json()).models[0].available,false);
  assert.ok(!reads.some(([name])=>name==="nexus_billing_balance"||name==="nexus_core_limits"));
  resetAccountFixture({gift:false,pro:false});
  assert.equal((await (await models()).json()).plan,"free");
});
test("neither account endpoint exposes wallet amounts or gift budgets",async()=>{
 resetAccountFixture();
 for(const get of [models,status]){
  const data=await (await get()).json();
  assert.deepEqual(data.wallet,{pro:true,owner:false,hasExtra:false,pending:false,limits:null});
  assert.equal(data.gift?.remaining,undefined);
 }
});
test("usage-only refresh reads the signed-in wallet without provider discovery",async()=>{
 const reads=resetAccountFixture();
 const req=new Request("https://example.invalid/api/models?usage=only&accountId=other");
 const response=await models(req);
 const data=await response.json();
 assert.equal(response.headers.get("cache-control"),"private, no-store");
 assert.equal(data.accountId,db.user.id);
 assert.deepEqual(Object.keys(data).sort(),["accountId","wallet"]);
 assert.deepEqual(reads.map(([name])=>name),["nexus_billing_environment","nexus_billing_balance"]);
 db.user=null;
 assert.equal((await models(req)).status,401);
});
