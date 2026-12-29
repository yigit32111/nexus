import assert from "node:assert/strict";
import test from "node:test";
import {
  RoutingWindow,
  catalogRates,
  routerMode,
} from "../lib/core/routing-window.ts";
import { selectRoute } from "../lib/core/auto-selection.ts";
import { compactHistory } from "../lib/core/smart-context.ts";
import { unitEconomics } from "../lib/core/cost-intelligence.ts";
import {
  buildChatFixture,
  request,
  resetChatFixture,
} from "./chat-pipeline-fixture.mjs";
const args = {
  requested: "auto",
  defaultId: "",
  query: "hello",
  images: 0,
  inputTokens: 100,
  maxCompletionTokens: 4096,
  stream: true,
};
const model = (id, extra = {}) => ({
  id: "fixture/" + id,
  context: 32000,
  vision: false,
  prompt: 0,
  completion: 0,
  request: 0,
  image: 0,
  supported: [],
  ...extra,
});
const sample = {
  at: 1,
  kind: "first",
  ok: true,
  latency: 12000,
  cost: 0,
  fallback: false,
  bytes: 0,
};
const pick = (
  models,
  mode = "active",
  health = new RoutingWindow(),
  extra = {},
  now = 100,
) => selectRoute(models, { ...args, ...extra }, () => 0, health, mode, now);
test("shadow compares but cannot replace a response or grant premium", () => {
  const models = [
    model("a", { maxCompletionTokens: 256 }),
    model("b"),
    model("fast", { prompt: 0.01 }),
  ];
  assert.equal(routerMode("TRUE"), "disabled");
  assert.equal(pick(models, "disabled").model.id, "fixture/a");
  const shadow = pick(models, "shadow");
  assert.equal(shadow.model.id, "fixture/a");
  assert.equal(shadow.decision.changed, true);
  assert.equal(pick(models).model.id, "fixture/b");
  assert.equal(pick(models.slice(-1)).model, undefined);
});
test("manual and planner requests keep their exact policy", () => {
  const models = [model("a", { maxCompletionTokens: 256 }), model("b")];
  for (const extra of [
    { requested: "fixture/a" },
    { purpose: "planner" },
    { stream: undefined },
  ]) {
    const result = pick(models, "active", undefined, extra);
    assert.equal(result.model.id, "fixture/a");
    assert.equal(result.decision, undefined);
  }
  assert.equal(
    pick(models, "active", undefined, { images: 1 }).model,
    undefined,
  );
  assert.equal(
    pick([model("a", { cachedInputCeiling: 0.02 })]).model,
    undefined,
  );
});
test("stream and JSON latency distributions are separate and expire", () => {
  const h = new RoutingWindow(),
    models = [model("a"), model("b")];
  for (let i = 0; i < 5; i++) h.observe("fixture/a", sample);
  assert.equal(pick(models, "active", h).model.id, "fixture/b");
  assert.equal(
    pick(models, "active", h, { stream: false }).model.id,
    "fixture/a",
  );
  assert.equal(pick(models, "active", h, {}, 900001).model.id, "fixture/a");
  assert.equal(h.snapshot(900001).length, 0);
});
test("health window rejects invalid and old samples and is bounded", () => {
  const h = new RoutingWindow();
  for (let i = 0; i < 210; i++) h.observe("fixture/" + i, sample);
  assert.equal(h.snapshot(100).length, 200);
  for (let i = 0; i < 80; i++)
    h.observe("fixture/a", { ...sample, at: 2, latency: i, prompt: "secret" });
  for (const s of [{ at: 1 }, { latency: NaN }])
    h.observe("fixture/a", { ...sample, ...s });
  for (const key of ["verified/x", "byok/x", "private text"])
    h.observe(key, sample);
  const rows = h.snapshot(3),
    a = rows[0];
  assert.equal(a.id, "fixture/a");
  assert.equal(a.count, 64);
  assert.equal(a.first.p95, 76);
  assert.equal(a.first.max,79);
  assert.equal(a.total.max,null);
  assert.ok(!JSON.stringify(rows).includes("secret"));
});
test("price versions are stable across permutations and reject invalid rates", () => {
  const a = model("a", { prompt: 0.000001 }),
    b = model("b");
  const v = catalogRates([a, b], 1);
  assert.equal(v.rows[0].input, 1);
  assert.equal(v.expires, 120001);
  assert.equal(v.revision, catalogRates([b, a], 999).revision);
  assert.notEqual(
    v.revision,
    catalogRates([a, { ...b, completion: 0.000002 }], 1).revision,
  );
  assert.equal(catalogRates([{ ...a, prompt: NaN }], 1).rows.length, 0);
});
test("unknown costs do not dilute averages and cache/BYOK are excluded", () => {
  const now = new Date("2026-12-25T12:00:00Z");
  const row = {
    model: "fixture/a:free",
    created_at: now.toISOString(),
    prompt_tokens: 100,
    completion_tokens: 100,
    cost_microusd: 10,
  };
  const report = unitEconomics(
    [
      row,
      { ...row, cost_microusd: 0 },
      { ...row, cost_microusd: null, prompt_tokens: 9999 },
      { ...row, completion_tokens: -1 },
      { ...row, model: "verified/x" },
      { ...row, model: "byok/x" },
    ],
    now,
  );
  assert.equal(report.length, 1);
  assert.equal(report[0].excluded, 2);
  assert.equal(report[0].zero, 1);
  assert.equal(report[0].perCall, 5n);
  assert.equal(report[0].perMillion, 25000n);
  assert.ok(report[0].unexpected);
});
const query = "Veritabanı performansını etkileyen faktörler nelerdir?";
const messages = () =>
  Array.from({ length: 31 }, (_, i) => ({
    role: i % 2 ? "assistant" : "user",
    content:
      i === 30
        ? query
        : "Veritabanı performansını indeksler etkiler. " +
          "Verileri düzenli denetle. ".repeat(110),
  }));
const opts = { enabled: true, v2: true, query, hasAttachments: false };
test("deduplicate old evidence by role and preserve recent turns byte for byte", () => {
  const m = messages(),
    snapshot = JSON.stringify(m);
  const result = compactHistory(m, opts),
    legacy = compactHistory(m, { ...opts, v2: false });
  assert.ok(result.savedBytes > legacy.savedBytes);
  assert.equal(JSON.parse(result.reference).length, 2);
  assert.deepEqual(result.messages.slice(-12), m.slice(-12));
  assert.equal(JSON.stringify(m), snapshot);
});
test("never drop old constraints, source snippets or numbers under v2", () => {
  for (const text of [
    "Tutar 500 TL.",
    "Önceki değil.",
    "do not delete",
    "http://example.org",
    "<div>",
    "const x = {}",
    "Sadece bu yöntemi kullan",
  ]) {
    const m = messages();
    m[0].content = text;
    assert.equal(compactHistory(m, opts).compacted, false, text);
  }
});
test("one real chat transport call, one observed answer, no extra payment", async () => {
  const { fixture, POST, routingSnapshot } = await buildChatFixture({
    routerV2: true,
  });
  resetChatFixture(fixture);
  const r = await POST(request());
  assert.equal(r.status, 200);
  assert.equal(fixture.requests.length, 1);
  assert.equal(fixture.settlements.length, 0);
  const [health] = routingSnapshot().models;
  assert.equal(health.id, "fixture/free");
  assert.equal(health.count, 1);
  assert.equal(health.known, 1);
  assert.equal(health.total.count, 1);
  resetChatFixture(fixture);
  fixture.user = null;
  assert.equal((await POST(request())).status, 401);
  assert.equal(routingSnapshot().models[0].count, 1);
});

test("health and rate API requires server-confirmed owner and never returns messages", async () => {
  const { build } = await import("esbuild");
  const bundle = await build({
    entryPoints: ["app/api/admin/routing/route.ts"],
    bundle: true,
    platform: "node",
    format: "esm",
    write: false,
    define: { "process.env.NEXUS_ROUTER_V2": '"shadow"' },
    plugins: [
      {
        name: "session",
        setup(b) {
          b.onResolve({ filter: /core\/permissions$/ }, () => ({
            path: "admin",
            namespace: "fixture",
          }));
          b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({
            contents:
              'export const getCoreAdmin=async()=>globalThis.routingUser,isCoreOwnerId=id=>id==="owner";',
          }));
        },
      },
    ],
  });
  const { GET } = await import(
    "data:text/javascript;base64," +
      Buffer.from(bundle.outputFiles[0].contents).toString("base64")
  );
  try {
    for (const user of [null, { id: "other" }]) {
      globalThis.routingUser = user;
      assert.equal((await GET()).status, 401);
    }
    globalThis.routingUser = { id: "owner" };
    const res = await GET();
    assert.equal(res.status, 200);
    assert.match(res.headers.get("cache-control"), /no-store/);
    const data = await res.json();
    assert.equal(data.mode, "shadow");
    assert.equal(data.policy, "auto-2.0");
    assert.doesNotMatch(JSON.stringify(data), /secret|message|prompt|owner/i);
  } finally {
    delete globalThis.routingUser;
  }
});
