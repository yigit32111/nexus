import test from "node:test";
import assert from "node:assert/strict";
import {includeUnlabelledZeroPriceModels,parseFreeCatalog} from "../lib/core/free-catalog.ts";
test("explicit free staging catalogue keeps production default and excludes unlabeled or paid variants",()=>{
 const item=(id,price="0")=>({id,name:id,architecture:{input_modalities:["text"],output_modalities:["text"]},context_length:16384,pricing:{prompt:price,completion:"0"},supported_parameters:["temperature"]});
 const data={data:[item("fixture/model:free"),item("fixture/zero"),item("fixture/paid:free","0.001")]};
 assert.equal(includeUnlabelledZeroPriceModels({}),true);
 assert.equal(includeUnlabelledZeroPriceModels({NEXUS_EXPLICIT_FREE_CATALOG_ONLY:"false"}),true);
 assert.equal(includeUnlabelledZeroPriceModels({NEXUS_EXPLICIT_FREE_CATALOG_ONLY:"true"}),false);
 assert.deepEqual(parseFreeCatalog(data,Date.now(),includeUnlabelledZeroPriceModels({})).map(m=>m.id),["fixture/model:free","fixture/zero"]);
 assert.deepEqual(parseFreeCatalog(data,Date.now(),includeUnlabelledZeroPriceModels({NEXUS_EXPLICIT_FREE_CATALOG_ONLY:"true"})).map(m=>m.id),["fixture/model:free"]);
});
