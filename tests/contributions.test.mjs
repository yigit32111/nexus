import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { buildChatFixture, resetChatFixture, request, usage } from "./chat-pipeline-fixture.mjs";
import { DEFAULT_PREFS } from "../types/nexus.ts";
import { buildChatRequest } from "../lib/chat/chat-request.ts";
import { quickTurnOptions, defaults, parseQuickOptions } from "../lib/cache/preferences.ts";
import {
  publicQuestion,
  publicAnswer,
  publishable,
  screenTurn,
} from "../lib/cache/contribution-policy.ts";

const question = "125 × 48 kaçtır?";
function compose(userId, model = "auto", stream = false) {
  const raw = buildChatRequest({
    activeChat: { id: "chat" },
    prefs: DEFAULT_PREFS,
    area: "chat",
    userId,
    outgoing: [{ role: "user", content: question }],
    approvedMemory: [],
    requestModel: model,
    spendingChoice: "capped",
    selectedFiles: [],
    semanticImageRouting: false,
  });
  Object.assign(raw.preferences, quickTurnOptions(defaults));
  return JSON.parse(JSON.stringify({ ...raw, stream }));
}

test("public grammar and context filter never import legacy consent or free-form personal data", () => {
  assert.equal(parseQuickOptions('{"contribute":true}').contribute, undefined);
  const body = compose(randomUUID());
  assert.equal(screenTurn(body).standalone, true);
  for (const value of [
    "7+8 kaç",
    "What is 8/2?",
    "Python nedir?",
    "Fotosentez nedir?",
    "Türkiye'nin başkenti neresi?",
    "İstanbul ne zaman fethedildi?",
    "What is gravity?",
  ])
    assert.ok(publicQuestion(value), value);
  for (const value of [
    "7+8 adım Yiğit",
    "What is my password?",
    "adı@email.com",
    "İlaç dozum kaç?",
    "1/0",
    "1/3",
    "125 × 48 kaçtır?\nÖzel",
    "17\u200b+4",
    "10000000000+3",
    "Bugün hava nasıl?",
    "Şifrem nedir?",
  ])
    assert.equal(publicQuestion(value), undefined, value);
  for (const value of [
    "ad@posta.org",
    "api key 12",
    "<script>",
    "A".repeat(1501),
    "555 555 12 34",
    "[a](https://example.com)",
  ])
    assert.equal(publicAnswer(value), false);
  const q = publicQuestion(question);
  for (const value of ["6000", "125 * 48 = 6000.", "**6000**"]) assert.ok(publishable(q, value));
  for (const value of ["6001", "1+2=6000", "5=6000", "6000 veya 8", "-6000"])
    assert.equal(publishable(q, value), false);
  for (const patch of [
    { memory: "context" },
    { messages: [...body.messages, ...body.messages] },
    { temporary: true },
    { projectId: "p" },
    { attachments: [{}] },
    { model: "byok/custom" },
    { funding: "personal_api" },
  ])
    assert.ok(!screenTurn({ ...body, ...patch })?.standalone);
  for (const patch of [
    { systemPrompt: "private" },
    { cloudMemory: true },
    { historyRecall: true },
    { openaiMemory: true },
    { skipResponseCache: true },
    { workspaceArea: "work" },
    { webSearch: true },
    { gemId: "private" },
    { ownerQuickReply: false },
  ])
    assert.ok(!screenTurn({ ...body, preferences: { ...body.preferences, ...patch } })?.standalone);
});

async function setup() {
  const { fixture: f, POST } = await buildChatFixture();
  resetChatFixture(f);
  const writes = [],
    checks = [],
    grant = randomUUID();
  const store = { grant, checks, writes };
  f.adminFrom = (table) => {
    if (table.startsWith("nexus_cache_manual"))
      return {
        select() {
          return this;
        },
        abortSignal: async () => ({ data: [] }),
      };
    assert.equal(table, "nexus_contribution_grants");
    const where = {};
    return {
      select() {
        return this;
      },
      eq(k, v) {
        where[k] = v;
        return this;
      },
      lte(k, v) {
        where[k] = v;
        return this;
      },
      async maybeSingle() {
        assert.equal(where.account_id, f.user.id);
        assert.equal(where.enabled, true);
        assert.equal(where.notice_version, 1);
        assert.ok(where.decided_at);
        return { data: store.grant ? { id: store.grant } : null };
      },
    };
  };
  f.contribution = (fn, args) => {
    if (fn === "nexus_contribution_match") {
      checks.push(args);
      if (store.failed) throw Error();
      return { data: store.row ? [store.row] : [] };
    }
    assert.equal(fn, "nexus_contribution_submit");
    writes.push(args);
    return { data: true };
  };
  const send = (body = compose(f.user.id), header = f.user.id) => {
    const req = request(body);
    if (header) req.headers.set("X-Nexus-Chat-Account", header);
    return POST(req);
  };
  f.response = () =>
    Response.json({
      choices: [{ message: { content: "6000", reasoning: "private" }, finish_reason: "stop" }],
      usage,
    });
  return { f, send, store };
}
test("only a completed opted-in answer reaches review, paid and Auto with SSE or JSON", async () => {
  const { f, send, store } = await setup();
  f.pro = true;
  for (const model of ["auto", "fixture/paid"])
    for (const stream of [false, true]) {
      const metrics = { ...usage, cost: model === "auto" ? 0 : 0.00002 };
      const delta = { content: "6000", reasoning: "do not store" };
      f.response = () =>
        stream
          ? new Response(
              "data: " +
                JSON.stringify({ choices: [{ delta, finish_reason: "stop" }], usage: metrics }) +
                "\n\ndata: [DONE]\n\n",
            )
          : Response.json({ choices: [{ message: delta, finish_reason: "stop" }], usage: metrics });
      const res = await send(compose(f.user.id, model, stream));
      assert.equal(res.status, 200);
      assert.match(await res.text(), /6000/);
      const row = store.writes.pop();
      assert.deepEqual(row, {
        p_question: question,
        p_answer: "6000",
        p_category: "math",
        p_model: model === "auto" ? "fixture/free" : model,
        p_user: f.user.id,
        p_grant: store.grant,
        p_key: store.checks.at(-1)?.p_key,
      });
      assert.equal(row.p_key.length, 64);
      assert.deepEqual(Object.keys(store.checks.at(-1)).sort(), ["p_key", "p_model"]);
    }
  assert.equal(f.settlements.length, 2);
});
test("no consent, wrong account, missing end, unsafe answer, cancellation and storage errors fail closed", async () => {
  const { f, send, store } = await setup();
  const body = compose(f.user.id);
  const grant = store.grant;
  store.grant = null;
  assert.equal((await send()).status, 200);
  store.grant = grant;
  assert.equal((await send(body, randomUUID())).status, 409);
  await send(body, "");
  await send({ ...body, memory: "private" });
  await send({ ...body, messages: [...body.messages, ...body.messages] });
  await send({ ...body, preferences: { ...body.preferences, skipResponseCache: true } });
  store.failed = true;
  assert.equal((await send()).status, 200);
  store.failed = false;
  for (const [content, finish_reason] of [
    ["6000", "length"],
    ["private@domain.com", "stop"],
    ["", "stop"],
    ["6000", "content_filter"],
  ]) {
    f.response = () => Response.json({ choices: [{ message: { content }, finish_reason }], usage });
    await send();
  }
  f.response = () =>
    new Response(
      "data: " +
        JSON.stringify({ choices: [{ delta: { content: "6000" }, finish_reason: "stop" }], usage }) +
        "\n\n",
    );
  await (await send({ ...body, stream: true })).text();
  const abort = new AbortController();
  const req = request(body, abort.signal);
  req.headers.set("X-Nexus-Chat-Account", f.user.id);
  f.response = () => {
    abort.abort();
    return Response.json({ choices: [{ message: { content: "6000" }, finish_reason: "stop" }], usage });
  };
  const { POST, fixture } = await buildChatFixture();
  Object.assign(fixture, f);
  await POST(req);
  assert.equal(store.writes.length, 0);
});
test("model, question and access checked before sharing, users who decline still receive ordinary answers", async () => {
  const { f, send, store } = await setup();
  store.grant = null;
  store.row = {
    id: randomUUID(),
    model_id: "fixture/free",
    question,
    answer: "6000",
    version: 2,
    approved_at: new Date().toISOString(),
    vote_token: randomUUID(),
  };
  for (const stream of [false, true]) {
    f.user = { id: randomUUID() };
    const response = await send(compose(f.user.id, "auto", stream));
    const text = await response.text();
    assert.match(text, /6000/);
    assert.match(text, /\/community/);
    assert.doesNotMatch(text, new RegExp(store.row.vote_token));
  }
  assert.equal(f.requests.length, 0);
  assert.equal(f.reservations.length, 0);
  assert.equal((await send(compose(f.user.id, "fixture/paid"))).status, 403);
  assert.equal(store.checks.length, 2);
  f.pro = true;
  await send(compose(f.user.id, "fixture/paid"));
  store.row.question = "125 × 49 kaçtır?";
  await send();
  store.row.question = question;
  store.row.answer = "6001";
  await send();
  assert.equal(f.requests.length, 3);
  assert.equal(store.writes.length, 0);
});
