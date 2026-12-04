import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const route=readFileSync(new URL("../app/api/chat/route.ts",import.meta.url),"utf8");
test("non-streamed response awaits settlement before parallel telemetry and returns after both records",()=>{
 const start=route.indexOf("const payload = await response.json()");
 const body=route.slice(start);
 const settle=body.indexOf("await settle(reportedCost(payload?.usage))");
 const parallel=body.indexOf("await Promise.all([");
 const health=body.indexOf('timed("healthWrite"');
 const usage=body.indexOf('timed("usageLog"');
 const end=body.indexOf("]);",parallel);
 const response=body.indexOf("return NextResponse.json",end);
 assert.ok(start>=0&&settle>=0&&parallel>settle&&health>parallel&&usage>health&&end>usage&&response>end);
 assert.match(body,/outcome\.recordHealth\?timed/);
 assert.match(body,/cost_microusd:reportedCost\(payload\?\.usage\)/);
});
