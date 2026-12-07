import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {publicVideoJobStatus} from "../lib/providers/video-job-status.ts";
const owner="11111111-1111-4111-8111-111111111111",id="22222222-2222-4222-8222-222222222222";
const row={user_id:owner,request_id:id,state:"completed",updated_at:"2026-12-07T00:00:00Z",provider_job_id:"private",request_hash:"private",reserved_microusd:999};
test("completion remains awaiting review, with no private data or delivery link",()=>{
 assert.deepEqual(publicVideoJobStatus(owner,id,row),{requestId:id,state:"awaiting_review",updatedAt:"2026-12-07T00:00:00.000Z"});
});
test("all valid states normalize without claiming approval",()=>{
 for(const [state,want] of Object.entries({submitting:"submitting",unknown:"review_required",active:"processing",completed:"awaiting_review",failed:"failed",cancelled:"cancelled",expired:"expired"}))
  assert.equal(publicVideoJobStatus(owner,id,{...row,state}).state,want);
});
test("cross-account, wrong job and invalid rows fail closed",()=>{
 for(const r of [null,{...row,user_id:id},{...row,request_id:owner},{...row,state:"stored"},{...row,state:"__proto__"},{...row,updated_at:"invalid"}])
  assert.equal(publicVideoJobStatus(owner,id,r),null);
 assert.equal(publicVideoJobStatus("bad",id,row),null);
});
test("route only reads scoped job state and has independent default-off gate",()=>{
 const s=readFileSync(new URL("../app/api/video/jobs/[id]/route.ts",import.meta.url),"utf8");
 assert.match(s,/NEXUS_VIDEO_STATUS_ENABLED!=="true"/);
 assert.match(s,/client\.auth\.getUser\(\)/);
 assert.match(s,/user\.is_anonymous===true/);
 assert.match(s,/\.eq\("user_id",user\.id\)\.eq\("request_id",id\)/);
 assert.match(s,/AbortSignal\.timeout\(4000\)/);
 assert.doesNotMatch(s,/export async function (POST|PUT|PATCH|DELETE)|\.rpc\(|\.insert\(|\.update\(|\.delete\(/);
});
