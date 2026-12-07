import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {catalogVideoRates} from "../lib/providers/video-price-preview.ts";
const model={id:"fixture/video",name:"Fixture",durations:[4,8],resolutions:["720p","1080p"],ratios:["16:9"],audio:true,pricingSkus:{"per-video-second":"0.50","per-video-second-1080p":"0.75","per-video-second-audio":"0.99","arbitrary":"1"}};
test("display-only rate multiplication is exact and uses documented SKU names",()=>{
 assert.deepEqual(catalogVideoRates(model,4,"1080p"),[{sku:"per-video-second",perSecond:"0.50",total:"2.00"},{sku:"per-video-second-1080p",perSecond:"0.75",total:"3.00"}]);
 assert.equal(catalogVideoRates({...model,pricingSkus:{"per-video-second":"0.000000000001"}},8,"720p")[0].total,"0.000000000008");
});
test("missing and unsupported rate metadata never invents a price",()=>{
 for(const [m,d,r] of [[undefined,4,"720p"],[model,5,"720p"],[model,4,"bad"],[{...model,pricingSkus:{"per-video-second":"NaN"}},4,"720p"]])assert.deepEqual(catalogVideoRates(m,d,r),[]);
});
test("studio keeps actual generation disabled",()=>{
 const ui=readFileSync(new URL("../components/VideoWorkspace.tsx",import.meta.url),"utf8");
 assert.match(ui,/className="vs-generate" disabled/);
 assert.match(ui,/nihai maliyet doğrulanmadı/);
 assert.doesNotMatch(ui,/method:\s*["']POST/);
});
test("worker requires explicit server settings and a complete moderation dependency",()=>{
 const s=readFileSync(new URL("../lib/providers/video-completion-service.ts",import.meta.url),"utf8");
 assert.match(s,/import "server-only"/);
 assert.match(s,/NEXUS_VIDEO_COMPLETION_WORKER_ENABLED!=="true"/);
 assert.match(s,/\|\|!moderator\|\|signal.aborted/);
 assert.match(s,/list:listVideoPollCandidates,run\},signal,1\)/);
 assert.doesNotMatch(s,/submitVideoPipeline|setInterval|export async function POST/);
});
