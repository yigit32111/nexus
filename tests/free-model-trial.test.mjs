import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { buildChatFixture, request, resetChatFixture, usage, answer } from "./chat-pipeline-fixture.mjs";
import { trialNotice, usageBalance } from "../lib/core/usage-balance.ts";
import { models, db, resetAccountFixture } from "./account-performance-fixture.mjs";

async function account() {
  const { POST, fixture: f } = await buildChatFixture();
  resetChatFixture(f);
  const slots = new Map();
  f.trial = ({ p_user, p_request }) => {
    if (f.pro) return { data: -2 };
    assert.equal(p_user, f.user.id);
    assert.match(p_request, /^[a-f0-9-]{36}$/);
    const used = slots.get(p_user) ?? new Set();
    slots.set(p_user, used);
    if (used.size === 5) return { data: -1 };
    used.add(p_request);
    return { data: 5 - used.size };
  };
  f.adminFrom = (table) => {
    assert.equal(table, "nexus_free_trials");
    const filter = {};
    return {
      delete() {
        return this;
      },
      eq(key, value) {
        filter[key] = value;
        if (filter.request_id) assert.ok(slots.get(filter.user_id).delete(value));
        return this;
      },
    };
  };
  return { f, send: (body = {}) => POST(request(body)), slots };
}

test("five total, even for concurrent sends, with no planner, cache or provider calls on subsequent requests", async () => {
  const { f, send, slots } = await account();
  const replies = await Promise.all(Array.from({ length: 8 }, () => send()));
  assert.equal(replies.filter((r) => r.ok).length, 5);
  assert.equal(f.requests.length, 5);
  assert.equal(slots.get(f.user.id).size, 5);
  for (const r of replies.filter((r) => !r.ok)) {
    assert.equal(r.status, 402);
    assert.deepEqual(await r.json(), { error: trialNotice, code: "trial_exhausted" });
  }
  const before = [...f.events];
  for (const body of [
    { stream: true },
    { model: "auto", useExtra: true },
    { model: "fixture/paid", useExtra: true },
    { model: "fixture/free", preferences: { skipResponseCache: true } },
    { comparison: true, excludeModel: "other" },
    {
      messages: [{ role: "user", content: "Uzay hakkında ayrıntılı bilgi ver" }],
      preferences: { webSearch: true },
    },
  ]) {
    assert.equal((await send(body)).status, 402);
  }
  assert.deepEqual(f.events, before);
  assert.equal(f.requests.length, 5);
  const id = f.user.id;
  f.user = { id: randomUUID() };
  assert.equal((await send()).status, 200);
  f.user = { id };
  f.pro = true;
  assert.equal((await send()).status, 200);
  f.pro = false;
  assert.equal((await send()).status, 402);
});
test("failed dispatches and local answers release the exact held slot, SSE spends one", async () => {
  const { send, f, slots } = await account();
  f.allow = false;
  assert.equal((await send()).status, 429);
  f.allow = true;
  assert.equal((await send({ model: "fixture/paid" })).status, 403);
  f.response = () => new Response(null, { status: 503 });
  assert.ok(!(await send()).ok);
  assert.equal(slots.get(f.user.id).size, 0);
  f.response = () =>
    new Response(
      "data: " +
        JSON.stringify({ choices: [{ delta: answer, finish_reason: "stop" }], usage }) +
        "\n\ndata: [DONE]\n\n",
    );
  assert.match(await (await send({ stream: true })).text(), /DONE/);
  assert.equal(slots.get(f.user.id).size, 1);
  f.response = () => Response.json({ choices: [{ message: answer, finish_reason: "stop" }], usage });
  const body = {
    messages: [{ role: "user", content: "Atom nedir?" }],
    preferences: { memoryMode: "off", responseCache: true },
  };
  await send(body);
  assert.equal((await (await send(body)).json()).usage.cacheHit, true);
  assert.equal(slots.get(f.user.id).size, 2);
});
test("trial store failure cannot dispatch and extra credits require a verified premium model", async () => {
  const { f, send } = await account();
  for (const result of [{ error: true }, { data: null }, { data: 5 }, { data: "1" }, { data: -3 }]) {
    f.trial = () => result;
    assert.equal((await send()).status, 503);
  }
  assert.deepEqual(f.events, []);
  f.trial = () => ({ data: -1 });
  f.extra = 150000;
  assert.equal((await send({ model: "auto", useExtra: true })).status, 402);
  assert.equal((await send({ model: "fixture/free", useExtra: true })).status, 402);
  assert.equal((await send({ model: "fixture/paid", useExtra: true })).status, 200);
  assert.equal(f.requests.length, 1);
});
test("trial count belongs to the authenticated account and hides rolling windows until subscribed", async () => {
  resetAccountFixture({ pro: false, gift: false });
  const user = db.user.id;
  const initial = db.read;
  db.read = (key, account) =>
    key === "nexus_free_trial" ? { data: account === user ? 0 : 5 } : initial(key, account);
  const data = await (
    await models(new Request("https://example.invalid/api/models?usage=only&accountId=other"))
  ).json();
  assert.equal(usageBalance(data, user).trialLeft, 0);
  assert.equal(usageBalance(data, user).limits, null);
  assert.equal(usageBalance(data, "other"), null);
  resetAccountFixture({ pro: true, gift: false });
  assert.equal((await (await models()).json()).wallet.trialLeft, undefined);
});
