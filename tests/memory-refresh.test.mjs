import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canRefreshMemory,acceptsMemoryRevision,MEMORY_REFRESH_INTERVAL_MS} from "../lib/workspace/memory-refresh.ts";
const state={ready:true,visible:true,inFlight:false,now:20000,lastRead:0};
test("only visible reviewed panels refresh, with single flight and minimum interval",()=>{
 assert.equal(MEMORY_REFRESH_INTERVAL_MS,30000);
 assert.equal(canRefreshMemory(state),true);
 for(const patch of [{ready:false},{visible:false},{inFlight:true},{lastRead:19000}])assert.equal(canRefreshMemory({...state,...patch}),false);
});
test("older responses cannot restore a cleared cloud snapshot",()=>{
 assert.equal(acceptsMemoryRevision(0,0),true);
 assert.equal(acceptsMemoryRevision(2,2),true);
 assert.equal(acceptsMemoryRevision(2,3),true);
 assert.equal(acceptsMemoryRevision(2,1),false);
 assert.equal(acceptsMemoryRevision(2,0),false);
 assert.equal(acceptsMemoryRevision(2,NaN),false);
});
test("refresh timer only invokes read; listener cleanup and write acknowledgement are retained",()=>{
 const src=readFileSync(new URL("../components/MemoryCloudPreview.tsx",import.meta.url),"utf8");
 assert.match(src,/if\(!autoRefresh\|\|phase!=="ready"\|\|edit\)return/);
 assert.match(src,/void reload\(\);\};/);
 assert.match(src,/window.clearInterval\(timer\)/);
 assert.match(src,/highestRevision.current=result.value.revision/);
 assert.match(src,/highestRevision.current=result.value;/);
 assert.match(src,/if\(!window.confirm\(confirmation\)\)return false/);
 assert.equal((src.match(/await saveMemorySnapshot\(/g)||[]).length,1);
});
