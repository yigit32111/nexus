/**
 * TASK-002: real HTTP helper code, injected identity verifier and in-memory store.
 * These are NOT Supabase Auth/JWT, RLS, SQL, Next.js or end-to-end tests.
 * No environment credentials, production endpoints or external services are used.
 */
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { createMemoryHandlers } from "../lib/workspace/memory-http.ts";
import { createCanvasCloudHandlers } from "../lib/workspace/canvas-cloud-http.ts";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const ORIGIN = "https://tenant-fixture.invalid";
let originalFetch;
let networkAttempts = 0;
before(() => {
  originalFetch = globalThis.fetch;
  globalThis.fetch = () => {
    networkAttempts++;
    throw new Error("External fetch is forbidden in this offline suite");
  };
});
after(() => {
  globalThis.fetch = originalFetch;
  assert.equal(networkAttempts, 0, "helpers must not attempt network access");
});

function snapshot(kind, label, revision = 1) {
  if (kind === "memory") return {
    revision,
    records: [{ id: `record-${label}`, text: `synthetic-${label}`, category: "Profil", approved: true, createdAt: 1 }],
  };
  const content = `synthetic-${label}`;
  return { revision, doc: {
    title: label, language: "text", content,
    versions: [{ id: `version-${label}`, label: "v1", content, createdAt: 1 }], activeVersionIndex: 0,
  } };
}

function harness(kind, options = {}) {
  const prefix = kind === "memory" ? "NEXUS_DURABLE_MEMORY" : "NEXUS_CANVAS_CLOUD";
  const header = kind === "memory" ? "X-Nexus-Memory-Account" : "X-Nexus-Canvas-Account";
  const env = {
    NEXT_PUBLIC_APP_URL: ORIGIN,
    [`${prefix}_ENABLED`]: "true", [`${prefix}_ALL_USERS`]: "true",
    ...options.env,
  };
  const rows = new Map([[A, snapshot(kind, "A")], [B, snapshot(kind, "B")]]);
  const calls = [];
  let identity = { id: A, is_anonymous: false };
  let authFailure;
  const create = kind === "memory" ? createMemoryHandlers : createCanvasCloudHandlers;
  const handlers = create({
    env,
    isOwner: options.isOwner ?? (() => false),
    verifiedUser: async () => { if (authFailure) throw authFailure; return identity; },
    read: async (user, signal) => {
      calls.push({ op: "read", id: user.id });
      assert.ok(signal instanceof AbortSignal);
      if (options.readError) return { data: null, error: true };
      return { data: structuredClone(rows.get(user.id) ?? null), error: null };
    },
    write: async (user, value, signal) => {
      calls.push({ op: "write", id: user.id });
      assert.ok(signal instanceof AbortSignal);
      if (options.writeError) return { data: null, error: true };
      const existing = rows.get(user.id);
      if ((existing?.revision ?? 0) !== value.revision) return { data: null, error: null };
      const revision = value.revision + 1;
      rows.set(user.id, structuredClone({ ...value, revision }));
      return { data: revision, error: null };
    },
  });
  const request = (method, opts = {}) => {
    const headers = new Headers();
    const account = Object.hasOwn(opts, "account") ? opts.account : identity?.id;
    if (account !== null && account !== undefined) headers.set(header, account);
    if (method === "POST") {
      headers.set("content-type", "application/json");
      const origin = Object.hasOwn(opts, "origin") ? opts.origin : ORIGIN;
      if (origin !== null) headers.set("origin", origin);
    }
    for (const [name, value] of Object.entries(opts.headers ?? {})) headers.set(name, value);
    const body = method === "POST" ? JSON.stringify(opts.body ?? snapshot(kind, "new")) : undefined;
    return new Request(ORIGIN + "/api/" + kind + (opts.query ?? ""), { method, headers, body, signal: opts.signal });
  };
  return {
    handlers, rows, calls, request,
    as: id => { identity = id === null ? null : { id, is_anonymous: false }; },
    anonymous: () => { identity = { id: A, is_anonymous: true }; },
    rejectAuth: reason => { authFailure = new Error(reason); },
  };
}

for (const kind of ["memory", "canvas"]) {
  for (const [name, configure] of [
    ["missing identity", h => h.as(null)],
    ["invalid session rejected by verifier (simulated)", h => h.rejectAuth("invalid")],
    ["expired session rejected by verifier (simulated)", h => h.rejectAuth("expired")],
    ["anonymous identity", h => h.anonymous()],
  ]) {
    test(`${kind}: ${name} denies GET/POST before store access`, async () => {
      const h = harness(kind); configure(h);
      for (const method of ["GET", "POST"]) {
        const response = await h.handlers[method](h.request(method, { account: A }));
        assert.equal(response.status, 401);
        assert.equal(response.headers.get("cache-control"), "private, no-store");
        assert.equal(response.headers.get("cross-origin-resource-policy"), "same-origin");
      }
      assert.deepEqual(h.calls, []);
    });
  }
  test(`${kind}: missing account header denies before store access`, async () => {
    const h = harness(kind);
    for (const method of ["GET", "POST"]) assert.equal((await h.handlers[method](h.request(method, { account: null }))).status, 409);
    assert.deepEqual(h.calls, []);
  });
  for (const [caller, target] of [[A, B], [B, A]]) {
    test(`${kind}: ${caller[0]} cannot read/update/clear ${target[0]} via forged header`, async () => {
      const h = harness(kind); h.as(caller);
      const beforeRows = structuredClone(h.rows);
      const clear = kind === "memory" ? { revision: 1, records: [] } : { revision: 1, doc: null };
      assert.equal((await h.handlers.GET(h.request("GET", { account: target }))).status, 409);
      for (const body of [snapshot(kind, "overwrite"), clear]) {
        assert.equal((await h.handlers.POST(h.request("POST", { account: target, body }))).status, 409);
      }
      assert.deepEqual(h.calls, []);
      assert.deepEqual(h.rows, beforeRows);
    });
  }
  test(`${kind}: query selectors cannot override authenticated read identity`, async () => {
    const h = harness(kind);
    for (const [caller, target] of [[A, B], [B, A]]) {
      h.as(caller);
      const response = await h.handlers.GET(h.request("GET", { query: `?user_id=${target}&accountId=${target}` }));
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), h.rows.get(caller));
    }
    assert.deepEqual(h.calls, [{ op: "read", id: A }, { op: "read", id: B }]);
  });
  test(`${kind}: body owner injection is rejected without a write`, async () => {
    const h = harness(kind);
    for (const field of ["user_id", "accountId", "owner_id"]) {
      const response = await h.handlers.POST(h.request("POST", { body: { ...snapshot(kind, "attack"), [field]: B } }));
      assert.equal(response.status, 400);
    }
    assert.deepEqual(h.calls, []);
  });
  test(`${kind}: own create/update/clear preserves other account and rejects stale revision`, async () => {
    const h = harness(kind);
    const untouched = structuredClone(h.rows.get(B));
    h.rows.delete(A);
    assert.equal((await h.handlers.POST(h.request("POST", { body: snapshot(kind, "created", 0) }))).status, 200);
    assert.equal((await h.handlers.POST(h.request("POST", { body: snapshot(kind, "updated", 1) }))).status, 200);
    assert.equal((await h.handlers.POST(h.request("POST", { body: snapshot(kind, "stale", 1) }))).status, 409);
    const clear = kind === "memory" ? { revision: 2, records: [] } : { revision: 2, doc: null };
    assert.equal((await h.handlers.POST(h.request("POST", { body: clear }))).status, 200);
    assert.deepEqual(h.rows.get(A), { ...clear, revision: 3 });
    assert.deepEqual(h.rows.get(B), untouched);
    assert.ok(h.calls.every(call => call.id === A));
  });
  test(`${kind}: missing/null/foreign/cross-site origins cannot write`, async () => {
    const h = harness(kind);
    for (const opts of [
      { origin: null }, { origin: "null" }, { origin: "https://other.invalid" },
      { headers: { "sec-fetch-site": "cross-site" } },
    ]) assert.equal((await h.handlers.POST(h.request("POST", opts))).status, 403);
    assert.deepEqual(h.calls, []);
  });
  test(`${kind}: disabled feature and excluded rollout deny before store`, async () => {
    const prefix = kind === "memory" ? "NEXUS_DURABLE_MEMORY" : "NEXUS_CANVAS_CLOUD";
    for (const env of [{ [`${prefix}_ENABLED`]: "false" }, { [`${prefix}_ALL_USERS`]: "false" }]) {
      const h = harness(kind, { env });
      for (const method of ["GET", "POST"]) assert.equal((await h.handlers[method](h.request(method))).status, 503);
      assert.deepEqual(h.calls, []);
    }
  });
  test(`${kind}: owner rollout does not authorize another account header`, async () => {
    const prefix = kind === "memory" ? "NEXUS_DURABLE_MEMORY" : "NEXUS_CANVAS_CLOUD";
    const h = harness(kind, { env: { [`${prefix}_ALL_USERS`]: "false" }, isOwner: id => id === A });
    assert.equal((await h.handlers.GET(h.request("GET", { account: B }))).status, 409);
    assert.deepEqual(h.calls, []);
    assert.equal((await h.handlers.GET(h.request("GET"))).status, 200);
    assert.deepEqual(h.calls, [{ op: "read", id: A }]);
  });
  test(`${kind}: aborted requests never reach the store`, async () => {
    const h = harness(kind); const controller = new AbortController(); controller.abort();
    for (const method of ["GET", "POST"]) assert.equal((await h.handlers[method](h.request(method, { signal: controller.signal }))).status, 400);
    assert.deepEqual(h.calls, []);
  });
  test(`${kind}: store errors fail closed`, async () => {
    const h = harness(kind, { readError: true, writeError: true });
    for (const method of ["GET", "POST"]) {
      const response = await h.handlers[method](h.request(method));
      assert.equal(response.status, 503);
      const text = await response.text();
      assert.ok(!text.includes("synthetic-"));
    }
    assert.deepEqual(h.rows.get(A), snapshot(kind, "A"));
  });
  test(`${kind}: rate limit is account-scoped without resetting another account`, async () => {
    const h = harness(kind);
    for (let i = 0; i < 30; i++) assert.equal((await h.handlers.GET(h.request("GET"))).status, 200);
    assert.equal((await h.handlers.GET(h.request("GET"))).status, 429);
    h.as(B); assert.equal((await h.handlers.GET(h.request("GET"))).status, 200);
    h.as(A); assert.equal((await h.handlers.GET(h.request("GET"))).status, 429);
    assert.equal(h.calls.length, 31);
  });
}
