import test from "node:test";
import assert from "node:assert/strict";
import {IMAGE_STORAGE_LIMITS,ORPHAN_GRACE_MS,canReserveImageStorage,isOrphanCleanupCandidate} from "../lib/providers/image-capacity.ts";
import {MAX_STORED_IMAGE_BYTES} from "../lib/providers/image-assets.ts";
const empty={bytes:0,objects:0,reservedBytes:0,reservedObjects:0,complete:true};
const owner="00000000-0000-4000-8000-000000000001",other="00000000-0000-4000-8000-000000000002",id="00000000-0000-4000-8000-000000000003";
const asset={id,ownerId:owner,state:"orphaned",orphanedAt:1000};
const snapshot={ownerId:owner,complete:true,assetIds:[]};
test("storage reservation accounts for existing and outstanding capacity",()=>{
 assert.equal(canReserveImageStorage(empty),true);
 assert.equal(canReserveImageStorage({...empty,bytes:IMAGE_STORAGE_LIMITS.bytes-MAX_STORED_IMAGE_BYTES}),true);
 assert.equal(canReserveImageStorage({...empty,bytes:IMAGE_STORAGE_LIMITS.bytes-MAX_STORED_IMAGE_BYTES,reservedBytes:1}),false);
 assert.equal(canReserveImageStorage({...empty,objects:49,reservedObjects:1}),false);
 assert.equal(canReserveImageStorage({...empty,objects:50}),false);
});
test("incomplete or malformed quota snapshots fail closed",()=>{
 for(const usage of [{...empty,complete:false},{...empty,bytes:-1},{...empty,reservedBytes:NaN},{...empty,objects:1.5}])assert.equal(canReserveImageStorage(usage),false);
 for(const bytes of [0,-1,MAX_STORED_IMAGE_BYTES+1,Infinity])assert.equal(canReserveImageStorage(empty,bytes),false);
});
test("orphan candidates require owner scope, grace period and complete reference inventory",()=>{
 const now=1000+ORPHAN_GRACE_MS;
 assert.equal(isOrphanCleanupCandidate(asset,snapshot,now),true);
 assert.equal(isOrphanCleanupCandidate(asset,snapshot,now-1),false);
 assert.equal(isOrphanCleanupCandidate(asset,{...snapshot,ownerId:other},now),false);
 assert.equal(isOrphanCleanupCandidate(asset,{...snapshot,complete:false},now),false);
 assert.equal(isOrphanCleanupCandidate(asset,{...snapshot,assetIds:[id]},now),false);
 assert.equal(isOrphanCleanupCandidate(asset,{...snapshot,assetIds:["invalid"]},now),false);
 assert.equal(isOrphanCleanupCandidate({...asset,state:"stored"},snapshot,now),false);
 assert.equal(isOrphanCleanupCandidate({...asset,orphanedAt:undefined},snapshot,now),false);
});
