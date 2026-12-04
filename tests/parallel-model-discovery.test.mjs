import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const route=readFileSync(new URL("../app/api/models/route.ts",import.meta.url),"utf8");
test("catalog and account lookups overlap only after authentication",()=>{
 const auth=route.indexOf("if(error||!user)");
 const parallel=route.indexOf("const [free,paid,wallet,gift] = await Promise.all([");
 const eligibility=route.indexOf("const eligible =");
 const grants=route.indexOf("const [billing,giftBilling] = await Promise.all([");
 assert.ok(auth>=0&&parallel>auth&&eligibility>parallel&&grants>eligibility);
 const reads=route.slice(parallel,route.indexOf("]);",parallel));
 for(const call of ["getFreeCatalog(base,key)","getPremiumCatalog(base,key)","balance(user.id)","giftStatus(user.id)"])assert.ok(reads.includes(call),call);
 assert.ok(route.includes("available:allowed.has(m.id)"));
 assert.ok(route.includes('"Cache-Control":"private, no-store"'));
});
