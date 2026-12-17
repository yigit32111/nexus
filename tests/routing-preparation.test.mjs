import test from "node:test";
import assert from "node:assert/strict";
import {prepareRoutingCatalog} from "../lib/core/routing-preparation.ts";
function deferred(){let resolve,reject;const promise=new Promise((r,j)=>{resolve=r;reject=j});return {promise,resolve,reject};}
test("automatic routing overlaps metadata and cooldown reads but awaits the mandatory gate",async()=>{
 const cooldown=deferred(),catalog=deferred(),advisory=deferred(),started=[];
 let settled=false;
 const pending=prepareRoutingCatalog({automatic:true,blocked:()=>false,refreshCooldowns:()=>{started.push("cooldown");return cooldown.promise},loadCatalog:()=>{started.push("catalog");return catalog.promise},refreshAdvisory:()=>{started.push("advisory");return advisory.promise}}).then(value=>{settled=true;return value});
 await Promise.resolve();
 assert.deepEqual(new Set(started),new Set(["cooldown","catalog","advisory"]));
 catalog.resolve(["model"]);advisory.resolve();await Promise.resolve();assert.equal(settled,false);
 cooldown.resolve();assert.deepEqual(await pending,["model"]);
});
test("known account hold starts no network work",async()=>{
 const forbidden=async()=>assert.fail("must not start metadata work");
 await assert.rejects(prepareRoutingCatalog({automatic:true,blocked:()=>true,refreshCooldowns:forbidden,loadCatalog:forbidden,refreshAdvisory:forbidden}),/CORE_COOLDOWN/);
});
test("new remote cooldown wins even when metadata lookup failed",async()=>{
 let blocked=false;
 await assert.rejects(prepareRoutingCatalog({automatic:true,blocked:()=>blocked,refreshCooldowns:async()=>{blocked=true},loadCatalog:async()=>{throw Error("CORE_CATALOG")},refreshAdvisory:async()=>{}}),/CORE_COOLDOWN/);
});
test("a hold arriving during catalog work prevents routing",async()=>{
 const catalog=deferred();let blocked=false;
 const pending=prepareRoutingCatalog({automatic:true,blocked:()=>blocked,refreshCooldowns:async()=>{},loadCatalog:()=>catalog.promise,refreshAdvisory:async()=>{}});
 await Promise.resolve();blocked=true;catalog.resolve(["model"]);
 await assert.rejects(pending,/CORE_COOLDOWN/);
});
test("manual model selection performs only its existing catalog lookup",async()=>{
 const forbidden=async()=>assert.fail("must not check auto health");
 assert.equal(await prepareRoutingCatalog({automatic:false,blocked:()=>true,refreshCooldowns:forbidden,loadCatalog:async()=>"manual",refreshAdvisory:forbidden}),"manual");
});
test("catalog failures remain failures, advisory rejection does not change verified routing",async()=>{
 const args={automatic:true,blocked:()=>false,refreshCooldowns:async()=>{},refreshAdvisory:async()=>{throw Error("telemetry")}};
 await assert.rejects(prepareRoutingCatalog({...args,loadCatalog:async()=>{throw Error("CORE_CATALOG")}}),/CORE_CATALOG/);
 assert.deepEqual(await prepareRoutingCatalog({...args,loadCatalog:async()=>["model"]}),["model"]);
});
