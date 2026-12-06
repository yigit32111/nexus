import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createVideoCatalogCache} from "../lib/providers/video-catalog-cache.ts";
const a=[{id:"fixture/a",name:"A",durations:[4],ratios:["16:9"],resolutions:["720p"],audio:false,pricingSkus:{}}];
const b=[{...a[0],id:"fixture/b"}];
test("catalog coalesces concurrent reads and expires without paid requests",async()=>{
 let now=0,calls=0;const cache=createVideoCatalogCache(()=>now,100);
 const load=async()=>{calls++;return a;};
 const responses=await Promise.all(Array.from({length:20},()=>cache.get("fixture-key",load)));
 assert.equal(calls,1);assert.ok(responses.every(x=>x===a));
 now=99;assert.equal(await cache.get("fixture-key",load),a);assert.equal(calls,1);
 now=100;assert.equal(await cache.get("fixture-key",async()=>{calls++;return b;}),b);assert.equal(calls,2);
});
test("catalog failure clears expired data and permits explicit retry",async()=>{
 let now=0;const cache=createVideoCatalogCache(()=>now,100);
 await cache.get("fixture-key",async()=>a);
 now=100;await assert.rejects(cache.get("fixture-key",async()=>{throw Error("unavailable");}),/unavailable/);
 assert.equal(await cache.get("fixture-key",async()=>b),b);
});
test("credential change isolates pending metadata and cache entries",async()=>{
 const cache=createVideoCatalogCache();let finish;
 const old=cache.get("old-fixture",()=>new Promise(resolve=>{finish=resolve;}));
 await Promise.resolve();
 assert.equal(await cache.get("new-fixture",async()=>b),b);
 finish(a);await old;
 assert.equal(await cache.get("new-fixture",async()=>{throw Error("unexpected reload");}),b);
});
test("catalog stays read-only, authenticates and resets stale UI selections",()=>{
 const route=readFileSync(new URL("../app/api/video/models/route.ts",import.meta.url),"utf8");
 const ui=readFileSync(new URL("../components/VideoWorkspace.tsx",import.meta.url),"utf8");
 assert.match(route,/getCoreAdmin\(\)/);assert.match(route,/catalogCache\.get\(key/);
 assert.match(route,/method:"GET"/);assert.match(route,/generationEnabled:false/);
 assert.match(ui,/setLoading\(true\);setNotice\(""\);setChecked\(false\);setModels\(\[\]\);setModelId\(""\)/);
});
