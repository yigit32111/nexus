import {APP_VERSION, APP_TITLE, ASSISTANT_NAME} from "../lib/core/app-version.ts";
import {DIAGNOSTIC_VERSION} from "../lib/core/diagnostic-fixtures.ts";
import {buildCompactCasualSystem, buildGreetingSystem} from "../lib/core/chat-system-prompt.ts";
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {offers} from "../lib/billing/offers.ts";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("checkout prices and model allowances are bounded and separate",()=>{
 assert.deepEqual([offers.pro.cents,offers.plus.cents,offers.extra.cents],[499,999,299]);
 assert.ok(offers.plus.cents > offers.pro.cents && offers.plus.allowance > offers.pro.allowance);
 assert.ok(offers.extra.cents > 0 && offers.extra.allowance > 0);
});
test("retired image route has no provider integration",()=>{
 const image=read("app/api/image/route.ts");
 assert.match(image,/status:410/);
 assert.doesNotMatch(image,/fetch\(|process\.env|HF_TOKEN|reserveRequest|writeUsageLog/);
 assert.doesNotMatch(read("app/ChatWorkspace.tsx"),/fetch\(\s*["']\/api\/image["']/);
 assert.doesNotMatch(read("lib/chat/workspace-send.ts"),/fetch\(\s*["']\/api\/image["']/);
 assert.doesNotMatch(read("lib/chat/workspace-image.ts"),/fetch\(\s*["']\/api\/image["']/);
 assert.match(read("lib/chat/workspace-image.ts"),/fetch\(\s*["']\/api\/image\/generate["']/);
 const generate=read("app/api/image/generate/route.ts");
 assert.match(generate,/!isCoreOwnerId\(user\.id\)/);
 assert.match(generate,/await reserveRequest\(user\.id,"image",/);
});
test("release manifest and package lock versions match",()=>{
 const pkg=JSON.parse(read("package.json")),lock=JSON.parse(read("package-lock.json"));
 const manifest=JSON.parse(read("public/manifest.webmanifest"));
 assert.match(pkg.version,/^\d+\.\d+\.\d+$/);
 assert.equal(lock.version,pkg.version);
 assert.equal(lock.packages[""].version,pkg.version);
 assert.equal(manifest.name,`NEXUS AI ${pkg.version}`);
});


test("public version labels and diagnostics match the package release",()=>{
 const {version}=JSON.parse(read("package.json"));
 assert.equal(APP_VERSION,version);
 assert.equal(APP_TITLE,`NEXUS AI ${version}`);
 assert.equal(ASSISTANT_NAME,`NEXUS ${version}`);
 assert.equal(DIAGNOSTIC_VERSION,version);
 assert.ok(read("README.md").startsWith(`# ${APP_TITLE}\n`));
 assert.ok(read("README.md").includes(`badge/version-${version}-`));
 assert.ok(read("components/NexusBrand.tsx").includes(">{APP_VERSION}<"));
 assert.ok(!read("app/workspace/WorkPanel.tsx").includes("NEXUS Workspace"));
 assert.ok(read("app/layout.tsx").includes("applicationName: APP_TITLE"));
 assert.ok(read("components/SettingsModal.tsx").includes('[t("Uygulama sürümü"), APP_TITLE]'));
});

test("short conversations identify the same version as the full assistant",()=>{
 for(const build of [buildCompactCasualSystem,buildGreetingSystem]){
  assert.ok(build({style:"",tone:""}).startsWith(`Sen ${ASSISTANT_NAME} adlı `));
 }
});
