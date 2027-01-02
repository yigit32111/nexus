import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "esbuild";
import { randomUUID } from "node:crypto";
import { manualDraft, manualKey, renderAnswer, yearExample } from "../lib/cache/manual.ts";

test("manual keys preserve meaning and dynamic years use Istanbul midnight", () => {
  assert.equal(renderAnswer(yearExample.answer, new Date("2027-12-31T20:59:59Z")), "Şu an 2027 yılındayız.");
  assert.equal(renderAnswer(yearExample.answer, new Date("2027-12-31T21:00:00Z")), "Şu an 2028 yılındayız.");
  assert.equal(renderAnswer("2027 sabit"), "2027 sabit");
  assert.equal(manualKey("  ŞU AN HANGİ   YILDAYIZ ?"), manualKey(yearExample.question));
  assert.notEqual(manualKey("Hangi yıldayız?"), manualKey("Hangi yılda değiliz?"));
  assert.notEqual(manualKey("10 m"), manualKey("10 M"));
  for (const change of [
    { aliases: [""] },
    { aliases: [yearExample.question] },
    { aliases: new Array(11).fill("a") },
    { answer: " " },
    { question: "a\nb" },
    { question: "?" },
    { answer: "{{hesap}}" },
    { answer: "a".repeat(1501) },
  ])
    assert.ok(manualDraft({ ...yearExample, ...change }).error);
});

const owner = randomUUID(),
  site = "https://example.invalid";
Object.assign(process.env, {
  NEXT_PUBLIC_APP_URL: site,
  RENDER_EXTERNAL_URL: site,
  NEXUS_GLOBAL_CACHE_ENABLED: "true",
  NEXUS_VERIFIED_KNOWLEDGE_ENABLED: "true",
  NEXUS_CACHE_STAGE: "100",
  NEXUS_CACHE_ANALYTICS_ENABLED: "false",
});
const bundle = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents:
      'export { GET, POST } from "./app/api/cache/route";export { cachedAnswer } from "./lib/cache/engine";',
  },
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
  plugins: [
    {
      name: "owner-fixture",
      setup(b) {
        b.onResolve(
          { filter: /^(server-only|.*utils\/supabase\/(admin|server)|.*core\/permissions)$/ },
          () => ({ path: "mock", namespace: "fixture" }),
        );
        b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({
          contents: `
      export const createClient=()=>({auth:{getUser:()=>({data:{user:{id:globalThis.actor,created_at:globalThis.signedUp}}})}});
      export const createAdminClient=()=>globalThis.manualStore;
      export const isCoreOwnerId=id=>id===${JSON.stringify(owner)};
    `,
        }));
      },
    },
  ],
});
const { GET, POST, cachedAnswer } = await import(
  "data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].contents).toString("base64")
);
const submit = (patch = {}, account = owner) =>
  POST(
    new Request(site + "/api/cache", {
      method: "POST",
      headers: { origin: site, "X-Nexus-Chat-Account": account, "Content-Type": "application/json" },
      body: JSON.stringify({ action: "saveManual", ...yearExample, publish: true, reviewed: true, ...patch }),
    }),
  );
const preferences = {
  quickAnswer: true,
  quickSemantic: true,
  memoryMode: "off",
  workspaceArea: "chat",
  style: "balanced",
  tone: "natural",
  thinkingMode: "balanced",
  temperature: 0.7,
};
const ask = (content, extra = {}) =>
  cachedAnswer(
    owner,
    { model: "auto", preferences, messages: [{ role: "user", content }], ...extra },
    new AbortController().signal,
  );

test("source-free owner reply is reviewed, exact, revocable and isolated in SSE and JSON", async () => {
  let row,
    reads = 0,
    stale = false;
  const id = randomUUID();
  globalThis.manualStore = {
    from(table) {
      let value,
        where = {};
      return {
        insert(newValue) {
          value = newValue;
          return this;
        },
        update(newValue) {
          value = newValue;
          return this;
        },
        eq(k, v) {
          where[k] = v;
          return this;
        },
        neq(k, v) {
          assert.notEqual(row?.[k], v);
          return this;
        },
        select() {
          return this;
        },
        single() {
          assert.equal(table, "nexus_cache_entries");
          if (row && Object.entries(where).some(([k, v]) => row[k] !== v))
            return { error: { code: "PGRST116" } };
          row = {
            ...row,
            ...value,
            id,
            version: (row?.version ?? 0) + 1,
            expires_at: new Date(Date.now() + 60000).toISOString(),
          };
          return { data: { id } };
        },
        abortSignal() {
          assert.equal(table, "nexus_cache_manual_active");
          reads++;
          if (where.id) {
            assert.deepEqual(where, { id, version: row.version });
            return { maybeSingle: () => ({ data: stale ? null : row }) };
          }
          return { data: row?.status === "VERIFIED" ? [row] : [] };
        },
      };
    },
  };
  globalThis.actor = randomUUID();
  assert.equal((await submit({}, globalThis.actor)).status, 403);
  globalThis.actor = owner;
  assert.equal((await submit({}, randomUUID())).status, 403);
  assert.equal((await submit({ reviewed: false })).status, 400);
  assert.equal((await submit({ answer: "" })).status, 400);
  assert.equal((await submit({ action: "save", source: "" })).status, 400);
  assert.equal((await submit({ publish: false, verified_by: owner, status: "VERIFIED" })).status, 200);
  assert.equal(row.verified_by, null);
  assert.equal(await ask(yearExample.question), undefined);
  assert.equal(
    (await submit({ id, version: 1, source: "https://example.invalid", verified_by: "another" })).status,
    200,
  );
  assert.equal(row.verified_by, owner);
  assert.equal(row.source, "");
  assert.equal((await submit({ id, version: 1 })).status, 409);
  const reply = await (await ask("Şuan hangi yıldayız?")).json();
  assert.equal(reply.reply, renderAnswer(yearExample.answer));
  assert.equal(reply.cache.origin, "manual");
  assert.equal(reply.cache.credits, 0);
  assert.ok(!("source" in reply.cache));
  const stream = await (await ask("Hangi yıldayız", { stream: true })).text();
  assert.ok(stream.includes(reply.reply) && stream.includes("/manual") && !stream.includes("{{"));
  assert.equal(await ask("Şu an hangi yıldayız? Almanca anlat."), undefined);
  stale = true;
  assert.equal(await ask(yearExample.question), undefined);
  stale = false;
  const before = reads;
  for (const extra of [
    { funding: "personal_api" },
    { temporary: true },
    { model: "paid" },
    { memory: "private" },
    { projectId: "p" },
    { preferences: { ...preferences, quickAnswer: false } },
    { preferences: { ...preferences, memoryMode: "on" } },
    { preferences: { ...preferences, skipResponseCache: true } },
    { attachments: [{}] },
    { messages: [{}, {}] },
  ])
    assert.equal(await ask(yearExample.question, extra), undefined);
  assert.equal(reads, before);
  process.env.NEXUS_CACHE_STAGE = "shadow";
  assert.equal(await ask(yearExample.question), undefined);
  process.env.NEXUS_CACHE_STAGE = "100";
  assert.equal(
    (await submit({ id, version: 2, question: "Nexus nedir?", answer: "Kendi cevabım.", aliases: [] }))
      .status,
    200,
  );
  assert.equal(await ask(yearExample.question), undefined);
  assert.equal((await (await ask("Nexus nedir?")).json()).reply, "Kendi cevabım.");
  assert.equal((await submit({ action: "status", id, version: 3, status: "DISABLED" })).status, 200);
  assert.equal(await ask("Nexus nedir?"), undefined);
});

test("only the signed-in owner can change audience and stale changes cannot restart publication", async () => {
  const policy = { enabled: false, ttl: { manual: 90 }, manual_audience: "owner", epoch: randomUUID() };
  const initial = policy.epoch;
  globalThis.manualStore = {
    from(table) {
      assert.equal(table, "nexus_cache_policies");
      let patch, epoch;
      return {
        update(v) { patch = v; return this; },
        eq(k, v) { assert.equal(k, "epoch"); epoch = v; return this; },
        select() { return this; },
        single() {
          if (epoch !== policy.epoch) return { error: { code: "PGRST116" } };
          Object.assign(policy, patch);
          return { data: { id: true } };
        },
      };
    },
  };
  const change = { action: "manualAudience", audience: "all", epoch: initial, enabled: true, ttl: {} };
  globalThis.actor = randomUUID();
  assert.equal((await submit(change, globalThis.actor)).status, 403);
  globalThis.actor = owner;
  assert.equal((await submit(change, randomUUID())).status, 403);
  for (const patch of [{ audience: true }, { audience: "everyone" }, { epoch: null }, { epoch: "" }])
    assert.equal((await submit({ ...change, ...patch })).status, 400);
  assert.equal(policy.manual_audience, "owner");
  assert.equal((await submit(change)).status, 200);
  assert.notEqual(policy.epoch, initial);
  assert.equal(policy.manual_audience, "all");
  assert.equal(policy.enabled, false);
  assert.deepEqual(policy.ttl, { manual: 90 });
  assert.equal((await submit({ ...change, audience: "owner" })).status, 409);
  assert.equal(policy.manual_audience, "all");
  assert.equal((await submit({ ...change, audience: "owner", epoch: policy.epoch })).status, 200);
  assert.equal(policy.manual_audience, "owner");
});

test("an opted-in Auto request cannot bypass the shared view, including revocation between reads", async () => {
  const user = randomUUID();
  const row = {
    ...manualDraft(yearExample).value, id: randomUUID(), version: 1, category: "manual",
    model: "manual-1", source: "", status: "VERIFIED", quality: 100,
    verified_at: new Date(Date.now() - 1000).toISOString(), expires_at: new Date(Date.now() + 60000).toISOString(),
  };
  let access = "owner";
  globalThis.manualStore = {
    from(table) {
      assert.equal(table, "nexus_cache_manual_shared");
      let reread = false;
      return {
        select() { return this; },
        eq() { reread = true; return this; },
        abortSignal() {
          if (reread) return { maybeSingle: () => ({ data: access === "all" ? row : null }) };
          return { data: access === "owner" ? [] : [row] };
        },
      };
    },
  };
  const run = () => cachedAnswer(user, {
    model: "auto", preferences, messages: [{ role: "user", content: yearExample.question }],
  }, new AbortController().signal);
  assert.equal(await run(), undefined);
  access = "revoked";
  assert.equal(await run(), undefined);
  access = "all";
  assert.equal((await (await run()).json()).reply, renderAnswer(yearExample.answer));
});

test("consent requires a verified account, notice revision and explicit choice, review is owner-only",async()=>{
  const account=randomUUID(),revision=randomUUID();
  const get=(scope,as=account)=>GET(new Request(site+"/api/cache?scope="+scope,{headers:{"X-Nexus-Chat-Account":as}}));
  globalThis.actor=account;
  globalThis.signedUp="2027-01-03T09:00:00Z";
  let consent=null;
  globalThis.manualStore={
    from(table){
      assert.equal(table,"nexus_contribution_grants");
      return {select(){return this},eq(k,v){assert.equal(k,"account_id");assert.equal(v,account);return this},
        maybeSingle:async()=>({data:consent})};
    },
    rpc(fn,args){
      assert.equal(fn,"nexus_contribution_consent");assert.equal(args.p_user,account);
      if(args.p_previous!==(consent?.id??null))return {data:null};
      consent={id:revision,enabled:args.p_enabled,notice_version:1};
      return {data:revision};
    }
  };
  assert.equal((await get("review")).status,403);
  assert.equal((await get("consent",owner)).status,403);
  assert.equal((await submit({action:"reviewContribution"},account)).status,403);
  assert.equal((await get("consent").then(r=>r.json())).data.prompt,true);
  globalThis.signedUp="2026-01-01T00:00:00Z";
  assert.equal((await get("consent").then(r=>r.json())).data.prompt,false);
  const opt={action:"contributionConsent",revision:null,enabled:false,noticeVersion:1};
  assert.equal((await submit({...opt,noticeVersion:0},account)).status,400);
  assert.equal((await submit({...opt,enabled:"true"},account)).status,400);
  assert.equal((await submit(opt,owner)).status,403);
  assert.equal((await submit(opt,account)).status,200);
  assert.deepEqual((await get("consent").then(r=>r.json())).data,{revision,enabled:false,prompt:false});
  assert.equal((await submit({...opt,enabled:true},account)).status,409);
  assert.equal((await submit({...opt,revision,enabled:true},account)).status,200);
  assert.equal((await get("consent").then(r=>r.json())).data.enabled,true);
});

test("admin approval enforces math, version and model, omitting account links and vote secrets",async()=>{
  const {createHash}=await import("node:crypto");
  const row={id:randomUUID(),question:"2+3",question_key:createHash("sha256").update("2+3").digest("hex"),answer:"7",model_id:"luna",status:"pending",version:1};
  globalThis.actor=owner;
  globalThis.manualStore={from(table){
    assert.equal(table,"nexus_contributions");
    let ok=true,patch;
    return {eq(k,v){ok&&=row[k]===v;return this},in(k,values){ok&&=values.includes(row[k]);return this},
      gt(){return this},order(){return this},select(s,options){if(options)assert.doesNotMatch(s,/grant|voter|account|token|user|question_key/);return this},
      range(){return {data:[row],count:1}},update(change){patch=change;return this},
      maybeSingle(){if(ok&&patch)Object.assign(row,patch);return {data:ok?row:null}}};
  }};
  const get=()=>GET(new Request(site+"/api/cache?scope=review",{headers:{"X-Nexus-Chat-Account":owner}}));
  assert.equal((await get().then(r=>r.json())).data.entries[0].expected,5);
  const review={action:"reviewContribution",id:row.id,version:1,decision:"approve",answer:"5",model_id:"other"};
  assert.equal((await submit({...review,reviewed:false})).status,400);
  assert.equal((await submit({...review,answer:"7"})).status,400);
  assert.equal((await submit(review)).status,200);
  assert.equal(row.status,"approved");assert.equal(row.model_id,"luna");assert.equal(row.answer,"5");
  assert.equal((await submit(review)).status,409);
});
