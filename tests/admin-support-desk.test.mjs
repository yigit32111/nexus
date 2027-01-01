import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=(p)=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("main admin navigation contains separate support desk and no test widgets",()=>{
 const s=read("app/admin/page.tsx");
 assert.match(s,/href="\/admin\/support"/);
 assert.doesNotMatch(s,/<(?:ModelBenchmarkAdmin|HaikuBenchmarkAdmin|DeveloperDiagnostics|DeveloperAccess|SupportCenter)\b/);
 assert.match(s,/view==="limits"&&isCoreOwnerId\(admin.id\)&&<GiftProAdmin/);
 assert.doesNotMatch(s,/CommercialReadiness|commercial-readiness|Satışa hazırlık|studio\/images|ImageStudio/);
});
test("support desk loads only after verified allowlisted admin authorization",()=>{
 const s=read("app/admin/support/page.tsx"),api=read("app/api/admin/support/route.ts"),p=read("lib/core/permissions.ts");
 assert.ok(s.indexOf("if(!admin)notFound()")<s.indexOf("createAdminClient().from"));
 assert.match(s,/const admin=await getCoreAdmin\(\)/);
 assert.match(s,/initialTickets=\{tickets\}/);
 assert.match(s,/index:false,follow:false/);
 assert.match(api,/async function admin\(\)\{return getCoreAdmin\(\)/);
 assert.equal((api.match(/if\(!await admin\(\)\)return reply/g)||[]).length,2);
 assert.match(p,/!error && user && isCoreAdminId\(user.id\)/);
 assert.match(p,/NEXUS_ADDITIONAL_ADMIN_USER_IDS/);
 assert.match(read("components/SupportCenter.tsx"),/yetkili yöneticiler tarafından görülebileceğini/);
});
