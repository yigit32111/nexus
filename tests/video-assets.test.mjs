import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {videoAssetPath,videoStorageAllowed,persistPrivateVideo,readOwnedVideo} from "../lib/providers/video-assets.ts";
const a="10000000-0000-4000-8000-000000000001",b="20000000-0000-4000-8000-000000000002",id="30000000-0000-4000-8000-000000000003";
const bytes=new Uint8Array([0,0,0,12,102,116,121,112,105,115,111,109]);
test("video paths are account-scoped and reject arbitrary input",()=>{
 assert.equal(videoAssetPath(a,id),a+"/"+id+".mp4");assert.notEqual(videoAssetPath(a,id),videoAssetPath(b,id));
 assert.equal(videoAssetPath(a,"../x"),null);assert.equal(videoAssetPath("https://example.com",id),null);
 assert.equal(videoStorageAllowed({},a,false),false);
 assert.equal(videoStorageAllowed({NEXUS_VIDEO_STORAGE_ENABLED:"true"},a,true),false);
});
test("read refuses cross-account and reserved rows before touching storage",async()=>{
 let calls=0;let row={id,user_id:b,state:"stored",bytes:12};
 const ops={find:async()=>row,download:async()=>{calls++;return bytes;}};
 assert.equal(await readOwnedVideo(a,id,ops),null);
 row={...row,user_id:a,state:"reserved"};assert.equal(await readOwnedVideo(a,id,ops),null);assert.equal(calls,0);
 row={...row,state:"stored"};assert.deepEqual(await readOwnedVideo(a,id,ops),bytes);assert.equal(calls,1);
 row={...row,bytes:13};assert.equal(await readOwnedVideo(a,id,ops),null);
});
test("save reserves before upload, commits once and retains ambiguous writes",async()=>{
 const calls=[];const ops={reserve:async()=>{calls.push("reserve");return true;},upload:async path=>{calls.push(path);return true;},commit:async()=>{calls.push("commit");return true;}};
 assert.equal(await persistPrivateVideo(a,id,bytes,ops),"stored");assert.deepEqual(calls,["reserve",a+"/"+id+".mp4","commit"]);
 calls.length=0;assert.equal(await persistPrivateVideo(a,id,bytes,{...ops,upload:async()=>{throw Error("unknown");}}),"unresolved");assert.deepEqual(calls,["reserve"]);
 calls.length=0;assert.equal(await persistPrivateVideo(a,id,new Uint8Array(12),ops),"invalid");assert.equal(calls.length,0);
});
test("SQL is private, service-only, bounded and locks owner quota",()=>{
 const sql=readFileSync(new URL("../supabase/manual/nexus_private_video_storage.sql",import.meta.url),"utf8");
 assert.match(sql,/enable row level security/);assert.match(sql,/as restrictive/);assert.match(sql,/from public,anon,authenticated/);assert.match(sql,/for update/);assert.match(sql,/false,50331648/);
});
