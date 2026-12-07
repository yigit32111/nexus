import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseVideoReadiness,videoReleaseReadiness} from "../lib/providers/video-release-readiness.ts";
test("readiness parser accepts verified infrastructure without enabling generation",()=>{
 const value=videoReleaseReadiness({storage:true,ledger:true});
 assert.deepEqual(parseVideoReadiness(value),value.gates);
});
test("missing, duplicate, unknown and prematurely unlocked gate evidence fails closed",()=>{
 const value=videoReleaseReadiness({storage:true,ledger:true});
 for(const bad of [null,{...value,generationEnabled:true},{...value,gates:value.gates.slice(1)},{...value,gates:[...value.gates.slice(1),value.gates[1]]},{...value,gates:value.gates.map(g=>g.id==="moderation"?{...g,state:"verified"}:g)}])assert.equal(parseVideoReadiness(bad),null);
});
test("readiness UI has no activation action and is primary-owner scoped",()=>{
 const panel=readFileSync(new URL("../components/VideoReadinessPanel.tsx",import.meta.url),"utf8");
 const page=readFileSync(new URL("../app/admin/page.tsx",import.meta.url),"utf8");
 assert.match(panel,/AI video üretimi kapalı/);
 assert.match(panel,/fetch\("\/api\/admin\/video-readiness"/);
 assert.doesNotMatch(panel,/method:\s*["']POST/);
 assert.match(page,/isCoreOwnerId\(admin.id\)&&<VideoReadinessPanel/);
});
