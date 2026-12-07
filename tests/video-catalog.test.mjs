import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseVideoCatalog,buildVideoRequest,parseVideoJob} from "../lib/providers/video-catalog.ts";
const row={id:"fixture/video",name:"Fixture Video",supported_durations:[8,4,4,0,200],supported_aspect_ratios:["16:9","9:16","bad"],supported_resolutions:["720p","1080p","bad"],generate_audio:true,pricing_skus:{generate:"0.50",bad:"unknown",constructor:"1"},secret:"not exposed"};
test("video capabilities are normalized, bounded and omit arbitrary fields",()=>{
 const models=parseVideoCatalog({data:[row,{...row,id:"invalid"},{...row,id:"fixture/no-durations",supported_durations:[]},row]});
 assert.equal(models.length,1);assert.deepEqual(models[0].durations,[4,8]);assert.deepEqual(models[0].ratios,["16:9","9:16"]);assert.deepEqual(models[0].pricingSkus,{generate:"0.50"});assert.equal(models[0].secret,undefined);
});
test("text-to-video request shape uses verified capabilities only",()=>{
 const models=parseVideoCatalog({data:[row]});
 const req={model:"fixture/video",prompt:" A forest at sunrise ",aspect_ratio:"16:9",duration:4,resolution:"720p",generate_audio:false};
 assert.deepEqual(buildVideoRequest({...req,callback_url:"https://invalid.example"},models),{...req,prompt:"A forest at sunrise"});
 for(const bad of [{...req,duration:3},{...req,prompt:" "},{...req,prompt:"x".repeat(2001)},{...req,resolution:"8k"},{...req,model:"other/video"},{...req,aspect_ratio:"21:9"}])assert.equal(buildVideoRequest(bad,models),null);
 assert.equal(buildVideoRequest({...req,generate_audio:true},parseVideoCatalog({data:[{...row,generate_audio:false}]})),null);
});
test("job response fixture rejects arbitrary URLs and unknown states",()=>{
 assert.deepEqual(parseVideoJob({id:"job-123",status:"completed",unsigned_urls:["https://example.invalid"],error:"sensitive"}),{id:"job-123",status:"completed"});
 assert.equal(parseVideoJob({id:"../private",status:"pending"}),null);
 assert.equal(parseVideoJob({id:"job-123",status:"unknown"}),null);
});
test("studio exposes only read-only authenticated metadata and no production submission",()=>{
 const api=readFileSync(new URL("../app/api/video/models/route.ts",import.meta.url),"utf8");
 const ui=readFileSync(new URL("../components/VideoWorkspace.tsx",import.meta.url),"utf8");
 assert.match(api,/getCoreAdmin\(\)/);assert.match(api,/method:"GET"/);assert.match(api,/generationEnabled:false/);assert.doesNotMatch(api,/export async function POST/);
 assert.match(ui,/className="vs-generate" disabled/);assert.match(ui,/buildVideoRequest/);assert.doesNotMatch(ui,/method:\s*["']POST/);
});

test("documented 1K, 2K and ultratall capabilities survive catalog normalization",()=>{
 const models=parseVideoCatalog({data:[{...row,supported_aspect_ratios:["9:21","16:9","bad"],supported_resolutions:["1K","2K","4K","8K"]}]});
 assert.deepEqual(models[0].ratios,["9:21","16:9"]);
 assert.deepEqual(models[0].resolutions,["1K","2K","4K"]);
 const req={model:row.id,prompt:"A forest",duration:4,aspect_ratio:"9:21",resolution:"2K",generate_audio:false};
 assert.deepEqual(buildVideoRequest(req,models),req);
 assert.equal(buildVideoRequest({...req,resolution:"8K"},models),null);
});
