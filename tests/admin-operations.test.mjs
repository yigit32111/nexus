import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { cacheAccess, parseOperations } from "../lib/core/admin-operations.ts";

const sample = {
  enabled: true, accepting: true, disabled: ["groq"], cache: true, overdue: 1,
  knowledge: { pending: 10, ready: 0, quarantined: 0 },
  events: { connect: { ok: 3, failed: 2 } },
};

test("owner report emits only whitelisted aggregates", () => {
  const report = parseOperations({
    ...sample, email:"private-marker", events:{ ...sample.events, "private-marker":{ok:2,failed:0} },
    knowledge:{...sample.knowledge, question:"private-marker"},
  });
  assert.equal(report.events.length, 4);
  assert.equal(report.events[0].ok, 3);
  assert.equal(report.events[0].failed, 2);
  assert.equal(report.events[1].ok, 0);
  assert.ok(!JSON.stringify(report).includes("private-marker"));
});
test("unknown security state, broken reports and missing counts are not healthy zeros", () => {
  assert.equal(parseOperations(null), null);
  for (const changes of [{events:null},{events:{connect:{ok:0}}},{overdue:-1},{disabled:["unknown"]},
    {enabled:"true"},{knowledge:{ready:1}}, {cache:0}, {events:[]}]) {
    assert.equal(parseOperations({...sample,...changes}),null);
  }
});
test("cache readiness requires rollout, policy and reviewed entries", () => {
  assert.equal(cacheAccess("100",true,0),"Onay bekliyor");
  assert.equal(cacheAccess("100",false,10),"Kapalı");
  assert.equal(cacheAccess("shadow",true,1),"Gölge");
  assert.equal(cacheAccess("internal",true,1),"Yalnızca sahip");
  assert.equal(cacheAccess("50",true,1),"Uygun trafiğin %50");
  assert.equal(cacheAccess("invalid",true,1),"Kapalı");
});
test("owner report stays behind authenticated server-only owner gate", () => {
  const read = f=>readFileSync(new URL("../"+f, import.meta.url),"utf8");
  const source = read("app/admin/page.tsx");
  assert.match(source,/await getCoreAdmin\(\);\s*if\(!admin\)notFound\(\);/);
  assert.match(source,/isCoreOwnerId\(admin.id\)&&<Suspense [^\n]*><AdminOperations\/>/);
  const panel = read("components/AdminOperations.tsx");
  assert.ok(panel.startsWith('import "server-only";'));
  assert.match(panel,/rpc\("nexus_admin_operations"\)/);
  assert.doesNotMatch(panel,/\.from\(|user_id|KEYRING|credential/);
});
