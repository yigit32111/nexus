import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseVideoJobStatusView,VIDEO_JOB_LABELS} from "../lib/providers/video-job-status-view.ts";
const id="22222222-2222-4222-8222-222222222222",job={requestId:id,state:"awaiting_review",updatedAt:"2026-12-07T00:00:00Z"};
test("valid state stays review pending, unknown fields never rendered",()=>{
 assert.deepEqual(parseVideoJobStatusView({job:{...job,assetUrl:"private",providerId:"private"}},id),{requestId:id,state:"awaiting_review",updatedAt:"2026-12-07T00:00:00.000Z"});
 for(const state of Object.keys(VIDEO_JOB_LABELS))assert.equal(parseVideoJobStatusView({job:{...job,state}},id).state,state);
});
test("wrong request and fabricated completion state fail closed",()=>{
 for(const change of [{requestId:"wrong"},{state:"saved"},{state:"__proto__"},{updatedAt:"invalid"}])assert.equal(parseVideoJobStatusView({job:{...job,...change}},id),null);
});
test("tracker is opt-in and read-only; account changes remount",()=>{
 const read=p=>readFileSync(new URL(p,import.meta.url),"utf8");
 const tracker=read("../components/VideoJobTracker.tsx"),workspace=read("../components/VideoWorkspace.tsx"),page=read("../app/studio/videos/page.tsx");
 assert.match(tracker,/X-Nexus-Video-Account/);
 assert.match(tracker,/pending\.current\?\.abort\(\)/);
 assert.match(tracker,/AbortSignal\.timeout\(6000\)/);
 assert.doesNotMatch(tracker,/method:\s*["']POST/);
 assert.match(workspace,/statusEnabled&&mode==="ai"&&<VideoJobTracker key=\{accountId\}/);
 assert.match(page,/process\.env\.NEXUS_VIDEO_STATUS_ENABLED==="true"/);
 assert.match(workspace,/className="vs-generate" disabled/);
});
