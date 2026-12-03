import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {imageAssetId,imageAssetPath,imageAssetUrl,imageStorageEnabled,validStoredImage,MAX_STORED_IMAGE_BYTES} from "../lib/providers/image-assets.ts";
const owner="00000000-0000-4000-8000-000000000001",other="00000000-0000-4000-8000-000000000002",id="00000000-0000-4000-8000-000000000003";
test("image asset keys are scoped by verified account and reject arbitrary paths",()=>{
 assert.equal(imageAssetPath(owner,id),owner+"/"+id+".jpg");
 assert.notEqual(imageAssetPath(owner,id),imageAssetPath(other,id));
 for(const v of ["../"+id,"https://example.test/a",id+".jpg",null,42]){assert.equal(imageAssetId(v),undefined);assert.equal(imageAssetPath(owner,v),null);assert.equal(imageAssetUrl(v),undefined);}
 assert.equal(imageAssetUrl(id),"/api/image/assets/"+id);
});
test("storage is explicitly enabled and bounded to JPEG",()=>{
 assert.equal(imageStorageEnabled({}),false);
 assert.equal(imageStorageEnabled({NEXUS_IMAGE_STORAGE_ENABLED:"false"}),false);
 assert.equal(imageStorageEnabled({NEXUS_IMAGE_STORAGE_ENABLED:"true"}),true);
 assert.equal(validStoredImage(Uint8Array.from([255,216,255,0,255,217])),true);
 assert.equal(validStoredImage(Uint8Array.from([137,80,78,71])),false);
 assert.equal(validStoredImage(new Uint8Array(MAX_STORED_IMAGE_BYTES+1)),false);
});
test("private retrieval derives storage path from authenticated owner and forbids public caching",()=>{
 const route=readFileSync(new URL("../app/api/image/assets/[id]/route.ts",import.meta.url),"utf8");
 assert.match(route,/getCoreAdmin\(\)/);assert.match(route,/isCoreOwnerId\(user.id\)/);
 assert.match(route,/loadGeneratedImage\(user.id,id\)/);
 assert.match(route,/private, no-store/);assert.match(route,/same-origin/);
 const adapter=readFileSync(new URL("../lib/providers/image-storage.ts",import.meta.url),"utf8");
 assert.match(adapter,/import "server-only"/);
 assert.match(adapter,/upsert:false/);
 assert.match(adapter,/imageAssetPath\(verifiedOwnerId,assetId\)/);
});
