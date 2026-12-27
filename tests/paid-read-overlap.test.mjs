import {chatPipelineSource} from "./chat-pipeline-source.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const route=chatPipelineSource();
const billing=readFileSync(new URL("../lib/billing/server.ts",import.meta.url),"utf8");
test("admin-only speculative reads overlap wallet lookup and keep authorization and reservation gates",()=>{
 const owner=route.indexOf('const adminPro = isCoreAdminId(user.id)');
 const availability=route.indexOf('const adminAvailability=paidChoice&&adminPro?');
 const remaining=route.indexOf('const adminRemaining=paidChoice&&adminPro?');
 const wallet=route.indexOf('const [wallet,gift]=await Promise.all(');
 const membership=route.indexOf('if (!adminPro && !giftChoice && !wallet?.pro && !extraFunded)');
 const budget=route.indexOf('if (paidBudget <= 0)');
 const reserve=route.indexOf('await reserveCompletion(');
 assert.ok(owner>=0&&owner<availability&&availability<remaining&&remaining<wallet&&wallet<membership&&membership<budget&&budget<reserve);
 assert.match(route,/adminRemaining\?\?readRemaining\(\)/);
 assert.match(route,/giftChoice && giftBilling \? giftBilling : adminAvailability\?\?billingAvailability/);
 assert.match(route,/if \(remainingError \|\| remaining == null \|\| !Number.isSafeInteger/);
});
test("billing availability overlaps only verified admin reads and still requires valid limits and grant or enabled paid mode",()=>{
 const start=billing.indexOf('async function readAvailability');
 const src=billing.slice(start,billing.indexOf('export async function checkEnvironment',start));
 assert.match(src,/isCoreAdminId\(adminId\).*NEXUS_BILLING_MODE !== "test"/);
 assert.match(src,/const adminRead=key&&admin\?readLimitsAndGrant\(\).catch\(\(\)=>null\):null/);
 assert.ok(src.indexOf('const modeRead = readMode()')<src.indexOf('const adminRead='));
 assert.ok(src.indexOf('const adminRead=')<src.indexOf('const mode=await modeRead'));
 assert.ok(src.indexOf('if (!key || (mode !== "live" && !admin))')<src.indexOf('const access=adminRead?await adminRead:await readLimitsAndGrant()'));
 assert.match(src,/if\(!access\)return unavailable/);
 assert.match(src,/if \(limits.error \|\| !limits.data\) return unavailable/);
 assert.match(src,/if \(!hasGrant && !paidEnabled\) return unavailable/);
 assert.match(src,/if \(!Number.isSafeInteger\(budget\) \|\| budget <= 0\) return unavailable/);
});

test("owner grant reuse is scoped to one verified owner and one request",()=>{
 assert.match(route,/createRequestBillingReader\(ownerChat\?user\.id:undefined\)/);
 assert.match(billing,/admin===verifiedOwnerId&&isCoreOwnerId\(admin\)/);
 assert.match(billing,/export function createRequestBillingReader\(verifiedOwnerId\?:string\)/);
 assert.match(billing,/billingAvailability:\(adminId\?:string\)=>readAvailability\(adminId,readMode,verifiedOwnerId,limits\)/);
 assert.match(route,/await reserveCompletion\(/);
});
