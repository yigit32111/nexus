// Public model metadata only: no auth header, inference, API keys, or account reads.
import assert from "node:assert/strict";
import {parseFreeCatalog,discoverFreeCatalog,FREE_DISCOVERY_URL} from "../lib/core/free-catalog.ts";
import {readCatalogResponse} from "../lib/core/catalog-response.ts";
import {premiumCatalog} from "../lib/billing/premium.ts";
import {chooseModel} from "../lib/core/model-policy.ts";
import {FREE_MODELS} from "../lib/core/plans.ts";
const read=(url,timeout)=>fetch(url,{
 headers:{Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(timeout)
}).then(readCatalogResponseSafe);
function readCatalogResponseSafe(response){return readCatalogResponse(response);}
const [payload,supplement]=await Promise.all([
 read("https://openrouter.ai/api/v1/models",20000),
 read(FREE_DISCOVERY_URL,4000).then(value=>({status:"ok",value})).catch(()=>({status:"unavailable",value:null}))
]);
const now=Date.now();
const primary=parseFreeCatalog(payload,now,true);
const catalog=discoverFreeCatalog(payload,supplement.value,now,true);
const primaryIds=new Set(primary.map(m=>m.id));
const added=catalog.filter(m=>!primaryIds.has(m.id));
assert.ok(catalog.length>=primary.length,"Supplement cannot remove primary models");
assert.equal(new Set(catalog.map(m=>m.id)).size,catalog.length,"Duplicate free IDs");
assert.ok(catalog.every(m=>m.prompt===0&&m.completion===0&&m.request===0&&m.image===0),"Nonzero price");
const paid=premiumCatalog(payload.data,undefined,true);
const text=chooseModel(catalog,"auto","","Merhaba",0,1024);
const vision=chooseModel(catalog,"auto","","Görseli açıkla",1,10240);
assert.ok(text,"No eligible zero-priced text model");
assert.ok(vision?.vision,"No eligible zero-priced vision model");
console.log(JSON.stringify({check:"public-free-catalog",primaryEligible:primary.length,supplementStatus:supplement.status,supplementRows:supplement.value?.data.length??null,added:added.map(m=>m.id),eligible:catalog.length,freeVisible:Math.min(100,catalog.length),paidVisible:Math.min(100,new Set(paid.map(m=>m.id)).size),visionEligible:catalog.filter(x=>x.vision).length,textRoute:text.id,visionRoute:vision.id,preferredAvailable:Object.fromEntries(Object.entries(FREE_MODELS).map(([role,id])=>[role,catalog.some(m=>m.id===id)])),inferenceCalls:0,credentialsUsed:false}));
