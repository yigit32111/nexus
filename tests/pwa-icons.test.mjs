import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {inflateSync} from "node:zlib";
import {renderPng,svgLogo} from "../scripts/generate-app-icons.mjs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("install manifest and apple icon use the same Gold logo at native sizes",()=>{
 const manifest=JSON.parse(read("public/manifest.webmanifest"));
 assert.equal(manifest.display,"standalone");
 assert.equal(manifest.start_url,"/");
 assert.equal(manifest.scope,"/");
 for(const size of [192,512]){
  assert.ok(manifest.icons.some(i=>i.sizes===size+"x"+size&&i.type==="image/png"&&i.src==="/nexus-app-"+size+"-v2.png"));
 }
 assert.ok(manifest.icons.some(i=>i.purpose.includes("maskable")));
 assert.ok(read("app/layout.tsx").includes("/nexus-apple-180-v2.png"));
 assert.equal(read("public/icon.svg"),svgLogo());
 assert.ok(JSON.parse(read("package.json")).scripts.prebuild.includes("generate-app-icons.mjs"));
});
test("generated app icons are real opaque PNGs with correct dimensions and valid image data",()=>{
 for(const size of [180,192,512]){
  const png=renderPng(size);
  assert.equal(png.subarray(0,8).toString("hex"),"89504e470d0a1a0a");
  assert.equal(png.readUInt32BE(16),size);assert.equal(png.readUInt32BE(20),size);
  assert.equal(png[25],2);
  const length=png.readUInt32BE(33);
  assert.equal(png.subarray(37,41).toString(),"IDAT");
  const data=inflateSync(png.subarray(41,41+length));
  assert.equal(data.length,size*(size*3+1));
  assert.equal(data[0],0);
  assert.deepEqual([...data.subarray(1,4)],[8,8,8]);
 }
});
