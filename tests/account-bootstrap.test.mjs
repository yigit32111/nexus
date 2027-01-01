import test from "node:test";
import assert from "node:assert/strict";
import {hydrateAccountPrefs,normalizeAccountStatus,normalizeAccountModels,preferenceStorageKey} from "../lib/core/account-bootstrap.ts";
test("preference hydration preserves cloud precedence and legacy storage keys",()=>{
 assert.equal(preferenceStorageKey("a"),"nexus_prefs_v3_a");
 assert.equal(hydrateAccountPrefs({theme:"light"},{theme:"dark"}).theme,"light");
 assert.equal(hydrateAccountPrefs(null,{theme:"light"}).theme,"light");
 assert.equal(hydrateAccountPrefs([],null).theme,"dark");
 const prefs=hydrateAccountPrefs({memoryItems:Array(110).fill({}),gems:Array(40).fill({}),appearance:{accent:"sage",density:"compact"},usageStats:{totalMessages:2}},null);
 assert.equal(prefs.memoryItems.length,100);assert.equal(prefs.gems.length,30);
 assert.equal(prefs.appearance.accent,"sage");assert.equal(prefs.usageStats.totalMessages,2);assert.equal(prefs.usageStats.totalImages,0);
});
test("status grants capabilities only to the verified account",()=>{
 const payload={accountId:"a",isAdmin:true,imageStudioEnabled:true,imageHistoryEnabled:true,canvasCloudEnabled:true,imageQuotaDisabled:true,plan:"pro",wallet:{pro:true,hasExtra:true},model:"fixture"};
 const own=normalizeAccountStatus(payload,"a");
 assert.equal(own.adminAccountId,"a");assert.equal(own.imageHistoryAccountId,"a");assert.equal(own.canvasCloudAccountId,"a");assert.equal(own.imageReservation,"");assert.equal(own.plan.hasExtraCredits,true);
 for(const id of ["b",""]){
  const foreign=normalizeAccountStatus(payload,id);
  assert.equal(foreign.adminAccountId,"");assert.equal(foreign.imageStudioAccountId,"");assert.equal(foreign.imageHistoryAccountId,"");assert.equal(foreign.canvasCloudAccountId,"");assert.equal(foreign.plan,null);assert.equal(foreign.model,"");assert.equal(foreign.imageReservation,"$0.25");
 }
 assert.equal(normalizeAccountStatus(null,"a").plan,null);
});
test("foreign catalog is hidden while legacy unscoped catalog confers no plan",()=>{
 const models=[{id:"fixture",free:true}];
 const owned=normalizeAccountModels({accountId:"a",plan:"pro",hasExtraCredits:true,models},"a");
 assert.equal(owned.matches,true);assert.equal(owned.plan.hasExtraCredits,true);assert.deepEqual(owned.models,models);
 const foreign=normalizeAccountModels({accountId:"b",plan:"pro",models},"a");
 assert.equal(foreign.foreign,true);assert.equal(foreign.plan,null);assert.deepEqual(foreign.models,[]);
 const legacy=normalizeAccountModels({models,plan:"pro"},"a");
 assert.equal(legacy.matches,false);assert.equal(legacy.plan,null);assert.deepEqual(legacy.models,models);
});

test("spending consent hydrates only recognized account choices; no default opt-out",()=>{
 assert.equal(hydrateAccountPrefs(null,null).chatSpendingPreference,undefined);
 assert.equal(hydrateAccountPrefs({chatSpendingPreference:"unlimited"},null).chatSpendingPreference,undefined);
 assert.equal(hydrateAccountPrefs({chatSpendingPreference:"capped"},{chatSpendingPreference:"account_budget"}).chatSpendingPreference,"capped");
 assert.equal(hydrateAccountPrefs(null,{chatSpendingPreference:"account_budget"}).chatSpendingPreference,"account_budget");
});

test("extra credits stay bound to the Free account",()=>{
 const data={accountId:"a",plan:"free",wallet:{pro:false,hasExtra:true}};
 assert.deepEqual(normalizeAccountStatus(data,"a").plan,{accountId:"a",plan:"free",hasExtraCredits:true});
 assert.equal(normalizeAccountStatus(data,"b").plan,null);
});
