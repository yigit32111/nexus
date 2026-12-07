import test from "node:test";
import assert from "node:assert/strict";
import {auditLocalClassifierCoverage} from "../lib/providers/local-classifier-coverage.ts";
const sha256="a".repeat(64);
const input={sha256,streams:[{index:0,kind:"video",units:2,channels:1},{index:1,kind:"audio",units:100,channels:2}]};
const row=(stream,channel,start,end,decision="clear")=>({stream,channel,start,end,decision});
const records=[row(0,0,0,1),row(0,0,1,2),row(1,0,0,50),row(1,0,50,100),row(1,1,0,100)];
const audit=(r=records,h=sha256)=>auditLocalClassifierCoverage(input,{sha256:h,records:r});
test("complete evidence covers each frame and every audio channel but does not approve media",()=>{
 assert.deepEqual(audit(),{status:"complete_evidence",covered:202,required:202});
 assert.deepEqual(audit([...records].reverse()),audit());
});
test("missing audio channel, missing frame, gaps, overlaps and uncertainty are incomplete",()=>{
 for(const r of [records.slice(0,-1),records.slice(1),[...records,row(1,0,10,20)],records.map((x,i)=>i===3?{...x,start:51}:x),records.map((x,i)=>i===0?{...x,decision:"uncertain"}:x)])assert.equal(audit(r).status,"incomplete");
});
test("no aggregate frame claim, wrong asset, out-of-bounds or unknown streams",()=>{
 for(const r of [[row(0,0,0,2),...records.slice(2)],[...records,row(2,0,0,1)],[...records,row(1,1,100,101)]])assert.equal(audit(r).status,"incomplete");
 assert.equal(audit(records,"b".repeat(64)).status,"incomplete");
});
test("a trusted rejection stops the whole media result",()=>{
 assert.equal(audit(records.map((x,i)=>i===0?{...x,decision:"block"}:x)).status,"blocked");
});
test("explicitly absent audio allows only video evidence; absent video and duplicate indices fail",()=>{
 assert.equal(auditLocalClassifierCoverage({sha256,streams:[input.streams[0]]},{sha256,records:records.slice(0,2)}).status,"complete_evidence");
 assert.equal(auditLocalClassifierCoverage({sha256,streams:[input.streams[1]]},{sha256,records:[]}).status,"incomplete");
 assert.equal(auditLocalClassifierCoverage({sha256,streams:[...input.streams,input.streams[1]]},{sha256,records}).status,"incomplete");
});
