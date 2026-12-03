import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseMemoryRecords,parseMemorySnapshotWrite,parseStoredMemorySnapshot,memoryRevision} from "../lib/workspace/memory-snapshot.ts";
const record={id:"fixture-1",text:"Example project",category:"Proje",approved:true,createdAt:123};
test("snapshot accepts bounded records and explicit empty updates",()=>{
 assert.deepEqual(parseMemorySnapshotWrite({revision:0,records:[record]}),{revision:0,records:[record]});
 assert.deepEqual(parseMemorySnapshotWrite({revision:4,records:[]}),{revision:4,records:[]});
 assert.deepEqual(parseStoredMemorySnapshot({revision:"5",records:[record]}),{revision:5,records:[record]});
});
test("snapshot rejects caller-controlled identity and invalid revisions",()=>{
 for(const value of [{revision:0,records:[],user_id:"other"},{revision:"0",records:[]},{revision:-1,records:[]},{revision:Number.MAX_SAFE_INTEGER,records:[]}])assert.equal(parseMemorySnapshotWrite(value),null);
 assert.equal(memoryRevision(null),undefined);
 assert.equal(parseStoredMemorySnapshot({revision:0,records:[]}),null);
});
test("records reject duplicate IDs, unexpected fields and invalid types",()=>{
 for(const records of [[record,record],[{...record,extra:"x"}],[{...record,approved:"true"}],[{...record,text:" "}],[{...record,text:"a".repeat(241)}],[{...record,createdAt:1.5}],[{...record,id:"../id"}],Array.from({length:101},(_,i)=>({...record,id:String(i)}))])assert.equal(parseMemoryRecords(records),null);
});
test("memory API remains gated, authenticated and owner scoped",()=>{
 const src=readFileSync(new URL("../app/api/memory/route.ts",import.meta.url),"utf8");
 const http=readFileSync(new URL("../lib/workspace/memory-http.ts",import.meta.url),"utf8");
 assert.match(src,/auth\.getUser\(\)/);
 assert.match(http,/matchesMemoryAccount\(user\.id,req\.headers\.get\("X-Nexus-Memory-Account"\)\)/);
 assert.match(http,/if\(!memoryAccessAllowed\(env,user\.id,isOwner\(user\.id\)\)\)/);
 assert.equal(http.match(/await authorize\(req\)/g)?.length,2);
 assert.match(src,/\.eq\("user_id",user\.id\)/);
 assert.match(src,/p_user:user\.id,p_expected:snapshot\.revision/);
 assert.match(http,/NEXUS_DURABLE_MEMORY_ENABLED!=="true"/);
 assert.match(http,/validSpecialOrigin\(req,/);
 assert.match(http,/private, no-store/);
 assert.match(http,/revision_conflict"\},409/);
});
