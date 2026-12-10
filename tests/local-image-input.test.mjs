import test from "node:test";
import assert from "node:assert/strict";
import {sniffImage,isImageCandidate,fittedImageSize} from "../lib/chat/local-image-input.ts";
const bytes=s=>new Uint8Array(Buffer.from(s,"hex"));
test("recognizes actual supported image headers without trusting filename",()=>{
 assert.equal(sniffImage(bytes("ffd8ff")), "image/jpeg");
 assert.equal(sniffImage(bytes("89504e470d0a1a0a")), "image/png");
 assert.equal(sniffImage(bytes("524946460000000057454250")), "image/webp");
 assert.equal(sniffImage(bytes("00000010667479706865696300000000")), "image/heic");
 assert.equal(sniffImage(bytes("00000010667479706176696600000000")), null);
 assert.equal(sniffImage(bytes("000000106674797069736f6d00000000")), null);
 assert.equal(sniffImage(bytes("474946383961")), null);
});
test("iPhone HEIC and generic MIME images are recognized but video and arbitrary types are not",()=>{
 assert.equal(isImageCandidate({name:"IMG_01.HEIC",type:""}),true);
 assert.equal(isImageCandidate({name:"IMG_01",type:"image/heif"}),true);
 assert.equal(isImageCandidate({name:"a.JPG",type:"application/octet-stream"}),true);
 assert.equal(isImageCandidate({name:"a.JPG",type:"text/plain"}),false);
 assert.equal(isImageCandidate({name:"a.mp4",type:"video/mp4"}),false);
});
test("conversion preserves proportions and rejects oversized or invalid raster dimensions",()=>{
 assert.deepEqual(fittedImageSize(4032,3024),{width:2560,height:1920});
 assert.deepEqual(fittedImageSize(3024,4032),{width:1920,height:2560});
 assert.deepEqual(fittedImageSize(640,480),{width:640,height:480});
 for(const d of [[0,100],[Infinity,10],[8193,20],[8000,8000]])assert.throws(()=>fittedImageSize(...d));
});
