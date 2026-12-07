import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {videoReleaseReadiness} from "../lib/providers/video-release-readiness.ts";
test("even verified schema and storage cannot enable generation",()=>{
 const r=videoReleaseReadiness({storage:true,ledger:true});
 assert.equal(r.generationEnabled,false);
 assert.deepEqual(r.gates.map(g=>g.state),["verified","verified","blocked","blocked","blocked","blocked","blocked"]);
});
test("missing infrastructure stays unverified",()=>{
 const r=videoReleaseReadiness({storage:false,ledger:false});
 assert.equal(r.generationEnabled,false);
 assert.equal(r.gates[0].state,"unverified");
 assert.equal(r.gates[1].state,"unverified");
});
test("diagnostics are owner-only and use HEAD reads",()=>{
 const src=readFileSync(new URL("../app/api/admin/video-readiness/route.ts",import.meta.url),"utf8");
 assert.match(src,/!user\|\|!isCoreOwnerId\(user.id\)/);
 assert.match(src,/head:true/);
 assert.doesNotMatch(src,/submitVideoPipeline|createVideoJob/);
});
