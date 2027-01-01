import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { DEFAULT_PREFS } from "../types/nexus.ts";
import { buildChatRequest } from "../lib/chat/chat-request.ts";
import { quickTurnOptions, defaults } from "../lib/cache/preferences.ts";
import { ownerQuestion, standaloneQuestion } from "../lib/cache/eligibility.ts";
import { consumeChatResponse, newChatResponseState } from "../lib/chat/response-transport.ts";
import { buildChatFixture, resetChatFixture, request } from "./chat-pipeline-fixture.mjs";

const owner = randomUUID();
const question = "2+2 kaç";
const stored = "Yönetici test yanıtı";
function compose(userId = owner, options = defaults) {
  const prefs = {
    ...DEFAULT_PREFS,
    style: "concise",
    tone: "friendly",
    thinkingMode: "fast",
    memoryMode: "hybrid",
    semanticEmbeddings: true,
  };
  const body = buildChatRequest({
    activeChat: { id: "current" },
    prefs,
    area: "chat",
    userId,
    outgoing: [
      { role: "user", content: "önceki mesaj" },
      { role: "assistant", content: "önceki yanıt" },
      { role: "user", content: question },
    ],
    approvedMemory: [{ id: "m", text: "private memory", category: "Tercih", approved: true, createdAt: 1 }],
    requestModel: "fixture/paid",
    requestModelInfo: { id: "fixture/paid", free: false },
    spendingChoice: "capped",
    selectedFiles: [],
    semanticImageRouting: false,
  });
  Object.assign(body.preferences, quickTurnOptions(options));
  return JSON.parse(JSON.stringify(body));
}

test("normal chat with selected model, custom style and hybrid memory returns the owner's exact reply before spending", async () => {
  const { fixture, POST } = await buildChatFixture({ cacheOwner: owner });
  resetChatFixture(fixture);
  fixture.user = { id: owner };
  const row = {
    id: randomUUID(),
    version: 1,
    model: "manual-1",
    category: "manual",
    status: "VERIFIED",
    source: "",
    question,
    aliases: [],
    manual_keys: [question],
    answer: stored,
    quality: 100,
    verified_at: new Date(Date.now() - 10000).toISOString(),
    expires_at: new Date(Date.now() + 60000).toISOString(),
  };
  const reads = [];
  let shared = false;
  fixture.adminFrom = (table) => {
    const filter = {};
    reads.push({ table, filter });
    return {
      select() {
        return this;
      },
      eq(k, v) {
        filter[k] = v;
        return this;
      },
      abortSignal() {
        if (table === "nexus_cache_manual_shared" && !shared) return { data: [] };
        return filter.id ? { maybeSingle: () => ({ data: row }) } : { data: [row] };
      },
    };
  };
  const body = compose();
  assert.notEqual(standaloneQuestion(body).scope, "STANDALONE");
  assert.equal(ownerQuestion(body), question);
  const response = await POST(request(body));
  assert.equal(response.status, 200);
  const output = await consumeChatResponse(response, newChatResponseState(), {
    onUpdate() {},
    onNotice() {},
    onUsage() {
      assert.fail("no model usage expected");
    },
  });
  assert.equal(output.content, stored);
  assert.match(output.model, /^verified\/.*\/manual$/);
  assert.equal(output.completionStatus, "complete");
  assert.deepEqual(reads, [
    { table: "nexus_cache_manual_active", filter: {} },
    { table: "nexus_cache_manual_active", filter: { id: row.id, version: 1 } },
  ]);
  assert.equal(
    fixture.requests.length + fixture.reservations.length + fixture.logs.length + fixture.routes.length,
    0,
  );
  const json = await (await POST(request({ ...body, stream: false }))).json();
  assert.equal(json.reply, stored);
  assert.equal(json.cache.credits, 0);
  assert.equal(json.cache.tokens, 0);
  const before = reads.length;
  fixture.user = { id: randomUUID() };
  const other = await POST(request({ ...compose(fixture.user.id), stream: false }));
  assert.ok(!(await other.text()).includes(stored));
  assert.deepEqual(reads.slice(before), [{ table: "nexus_cache_manual_shared", filter: {} }]);

  // No public rollout, opt-in or Auto selection. Only the server view changes.
  shared = true;
  const counts = () => [fixture.requests.length, fixture.reservations.length, fixture.routes.length];
  const previous = counts();
  const sharedBody = { ...compose(fixture.user.id), stream: false };
  assert.equal(sharedBody.preferences.quickAnswer, undefined);
  const jsonOther = await (await POST(request(sharedBody))).json();
  assert.equal(jsonOther.reply, stored);
  assert.equal(jsonOther.cache.credits, 0);
  assert.deepEqual(counts(), previous);
  assert.deepEqual(reads.slice(-2), [
    { table: "nexus_cache_manual_shared", filter: {} },
    { table: "nexus_cache_manual_shared", filter: { id: row.id, version: 1 } },
  ]);
  const after = reads.length;
  fixture.user.is_anonymous = true;
  assert.ok(!(await (await POST(request(sharedBody))).text()).includes(stored));
  assert.equal(reads.length, after);
});

test("owner shortcut ignores fresh, temporary, personal, project and non-chat turns", () => {
  const body = compose();
  assert.equal(ownerQuestion(compose(owner, { ...defaults, fresh: true })), undefined);
  assert.equal(quickTurnOptions(defaults).ownerQuickReply, true);
  for (const patch of [
    { temporary: true },
    { projectId: "p" },
    { model: "byok/x" },
    { funding: "personal_api" },
    { attachments: [{}] },
    { comparison: true },
    { messages: [...body.messages, { role: "assistant", content: question }] },
  ])
    assert.equal(ownerQuestion({ ...body, ...patch }), undefined);
  for (const patch of [
    { ownerQuickReply: false },
    { workspaceArea: "work" },
    { gemId: "x" },
    { systemPrompt: "custom" },
    { webSearch: true },
    { webAccess: true },
    { codeExecution: true },
    { liveVoice: true },
    { skipResponseCache: true },
  ])
    assert.equal(ownerQuestion({ ...body, preferences: { ...body.preferences, ...patch } }), undefined);
});
