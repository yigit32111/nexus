import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseVideoReviewSummary,VIDEO_REVIEW_LABELS} from "../lib/providers/video-review-summary.ts";
const zero=Object.fromEntries(Object.keys(VIDEO_REVIEW_LABELS).map(k=>[k,0]));
test("valid aggregate counts preserve zero and nonzero values",()=>{
 assert.deepEqual(parseVideoReviewSummary(zero),zero);
 assert.deepEqual(parseVideoReviewSummary({...zero,expired_lease:3}),{...zero,expired_lease:3});
});
test("missing, extra and malformed counts fail closed",()=>{
 for(const raw of [null,{},[],{...zero,extra:0},{...zero,expired_lease:-1},{...zero,expired_lease:"0"},{...zero,expired_lease:1.5},{...zero,expired_lease:Number.MAX_SAFE_INTEGER+1}])assert.equal(parseVideoReviewSummary(raw),null);
});
test("admin endpoint is owner-only and read-only",()=>{
 const s=readFileSync(new URL("../app/api/admin/video-reconciliation/route.ts",import.meta.url),"utf8");
 assert.match(s,/!owner\|\|!isCoreOwnerId\(owner.id\)/);
 assert.match(s,/rpc\("nexus_video_reconciliation_summary"\)/);
 assert.doesNotMatch(s,/export async function (POST|DELETE|PATCH|PUT)/);
});
