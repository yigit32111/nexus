import test from "node:test";
import assert from "node:assert/strict";
import {parseLocalMediaInventory,inspectLocalVideo} from "../lib/providers/local-media-inspector.ts";
const video={index:0,codec_type:"video",disposition:{attached_pic:0},duration:"1.000000",width:64,height:64,avg_frame_rate:"12/1",nb_read_frames:"12"};
const audio={index:1,codec_type:"audio",disposition:{attached_pic:0},duration:"1.000000",channels:2,sample_rate:"48000",nb_read_frames:"47"};
const media={format:{format_name:"mov,mp4,m4a,3gp,3g2,mj2",duration:"1.000000"},streams:[video,audio]};
test("inventory retains video and every audio stream without an approval result",()=>{
 const inventory=parseLocalMediaInventory(media,true);
 assert.deepEqual(inventory.streams.map(s=>[s.kind,s.frames]),[["video",12],["audio",47]]);
 assert.equal(parseLocalMediaInventory(media,false).streams[0].frames,null);
});
test("unsupported streams, missing counts and excessive dimensions fail closed",()=>{
 for(const item of [{...media,streams:[video,{...audio,codec_type:"subtitle"}]},{...media,streams:[{...video,nb_read_frames:"N/A"}]},{...media,streams:[{...video,width:3840}]},{...media,streams:[{...video,avg_frame_rate:"61/1"}]},{...media,streams:[{...video,disposition:{attached_pic:1}}]},{...media,format:{...media.format,duration:"31.000000"}},{...media,streams:[audio]}])assert.equal(parseLocalMediaInventory(item,true),null);
});
test("invalid bytes and cancelled inspection are unavailable",async()=>{
 assert.equal((await inspectLocalVideo(new Uint8Array(3),new AbortController().signal)).status,"unavailable");
 const c=new AbortController();c.abort();
 assert.equal((await inspectLocalVideo(Uint8Array.from([0,0,0,12,102,116,121,112,105,115,111,109]),c.signal)).status,"unavailable");
});
