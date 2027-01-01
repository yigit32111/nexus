import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { build } from "esbuild";
import {
  embedding,
  library,
  normalizeQuestion,
  resolveFact,
  validateCandidate,
  vectorVersion,
} from "../lib/cache/catalog.ts";
import { determineEligibility } from "../lib/cache/eligibility.ts";
import {
  MemoryCache,
  lookupExactMatch,
  lookupSemanticMatch,
  singleFlight,
} from "../lib/cache/layers.ts";
import { allowedCacheCommand } from "../lib/core/render-cache-redis.ts";
const f = library[0],
  row = {
    ...f,
    id: randomUUID(),
    version: 1,
    aliases: [],
    model: vectorVersion,
    verified_at: new Date().toISOString(),
    expires_at: new Date(Date.now() + 60000).toISOString(),
    status: "VERIFIED",
    quality: 100,
  };
const prefs = {
  quickAnswer: true,
  quickSemantic: true,
  memoryMode: "off",
  workspaceArea: "chat",
  tone: "natural",
  style: "balanced",
  temperature: 0.7,
  thinkingMode: "balanced",
};
const body = {
  preferences: prefs,
  messages: [{ role: "user", content: f.question }],
  model: "auto",
};
test("NFC Turkish dotted case and punctuation", () => {
  assert.equal(
    normalizeQuestion(
      "  TÜRKİYE’NİN  BAŞKENTİ NERESİDİR ?".normalize("NFD"),
      "tr",
    ),
    normalizeQuestion(f.question, "tr"),
  );
  assert.equal(normalizeQuestion("I İ", "tr"), "ı i");
});
for (const [a, b] of [
  ["5 + 5", "5 - 5"],
  ["2020 yılında", "2025 yılında"],
  ["Python nedir?", "Python ne değildir?"],
  ["100 USD", "100 EUR"],
  ["1.5 m", "15 m"],
  ["2 ^ 10", "10 ^ 2"],
  ["a()", "A()"],
])
  test(a + " differs from " + b, () =>
    assert.notEqual(normalizeQuestion(a, "tr"), normalizeQuestion(b, "tr")),
  );
test("deny by default, even with exact public text", () => {
  assert.equal(determineEligibility(body), "PUBLIC_CACHEABLE");
  for (const extra of [
    { memory: "hidden" },
    { temporary: true },
    { attachments: [{}] },
    { projectId: "x" },
    { messages: body.messages.concat(body.messages) },
    { funding: "personal_api" },
    { model: "manual" },
    { unknown: true },
    { useExtra: true },
  ])
    assert.notEqual(
      determineEligibility({ ...body, ...extra }),
      "PUBLIC_CACHEABLE",
    );
  for (const k of [
    "cloudMemory",
    "gemInstruction",
    "gemId",
    "webSearch",
    "historyRecall",
    "codeExecution",
    "skipResponseCache",
    "memoryMode",
    "liveVoice",
    "systemPrompt",
    "profile",
    "location",
    "semanticEmbeddings",
  ])
    assert.notEqual(
      determineEligibility({ ...body, preferences: { ...prefs, [k]: true } }),
      "PUBLIC_CACHEABLE",
    );
});
test("never accept near matches without all metadata", () => {
  for (const patch of [
    { answer: "" },
    { source: "fake" },
    { status: "DRAFT" },
    { expires_at: "invalid" },
    { quality: 94 },
    { lang: "en" },
    { intent: "capital-de" },
    { aliases: ["private"] },
  ])
    assert.ok(!validateCandidate(f, { ...row, ...patch }));
  assert.ok(!lookupSemanticMatch(f, [{ candidate: row, score: 0.97 }], 0.9));
  assert.ok(
    !lookupSemanticMatch(
      f,
      [{ candidate: { ...row, model: "old" }, score: 1 }],
      0.98,
    ),
  );
  assert.deepEqual(embedding(f), embedding(library[2]));
});
test("bounded LRU, eviction, restart and absolute expiry", () => {
  const c = new MemoryCache(5000);
  for (let i = 0; i < 200; i++) c.set(String(i), row);
  assert.ok(c.bytes <= 5000);
  assert.ok(!c.get("0"));
  assert.ok(c.get("199"));
  assert.ok(!c.get("199", Date.now() + 61000));
  assert.ok(!new MemoryCache(5000).get("199"));
});
test("100 waiters coalesce and rejection releases flight", async () => {
  let n = 0;
  const load = async () => {
    n++;
    return row;
  };
  await Promise.all(
    Array.from({ length: 100 }, () => singleFlight("public", load)),
  );
  assert.equal(n, 1);
  await assert.rejects(
    singleFlight("public", async () => {
      throw Error();
    }),
  );
  await singleFlight("public", load);
  assert.equal(n, 2);
});
test("Redis NX lock / TTL, poisoned payload, outage and new epoch", async () => {
  process.env.NEXUS_REDIS_RESPONSE_CACHE_ENABLED = "true";
  const storage = new Map();
  const cmd = async (a) => {
    assert.ok(allowedCacheCommand(a));
    if (a[0] === "GET") return storage.get(a[1]) ?? null;
    storage.set(a[1], a[2]);
    return "OK";
  };
  const lookup = (epoch, fn) =>
    lookupExactMatch(
      f,
      f.question,
      epoch,
      row.id,
      1,
      false,
      async () => row,
      fn,
    );
  assert.equal((await lookup("1", cmd)).layer, "L0");
  assert.equal((await lookup("1", cmd)).layer, "L2");
  for (const key of storage.keys())
    storage.set(key, JSON.stringify({ ...row, answer: "poison" }));
  assert.equal((await lookup("1", cmd)).row.answer, f.answer);
  assert.equal((await lookup("2", async () => undefined)).layer, "L0");
  process.env.NEXUS_REDIS_RESPONSE_CACHE_ENABLED = "false";
});
const bundle = await build({
  entryPoints: ["lib/cache/engine.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
  plugins: [
    {
      name: "stub",
      setup(b) {
        b.onResolve(
          {
            filter:
              /^(server-only|.*utils\/supabase\/admin|.*core\/permissions)$/,
          },
          () => ({ path: "db", namespace: "stub" }),
        );
        b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({
          contents:
            "export const createAdminClient=()=>globalThis.cacheDB,isCoreOwnerId=()=>false;",
        }));
      },
    },
  ],
});
const { cachedAnswer, receipt } = await import(
  "data:text/javascript;base64," +
    Buffer.from(bundle.outputFiles[0].contents).toString("base64")
);
test("free Auto dispatch, shadow, bypass, stale revision, kill switch and no credit calls", async () => {
  const metrics = [];
  let revision = 1;
  globalThis.cacheDB = {
    rpc(name) {
      assert.ok(["nexus_cache_head", "nexus_cache_nearest"].includes(name));
      return {
        abortSignal() {
          return this;
        },
        data: [{ candidate: row, score: 1 }],
        maybeSingle() {
          return { data: { ...row, epoch: "a", version: revision } };
        },
      };
    },
    from(table) {
      if (table === "nexus_cache_manual_active")
        return {select:()=>({abortSignal:()=>({data:[]})})};
      assert.ok(["nexus_cache_entries", "nexus_cache_metrics"].includes(table));
      return {
        insert(m) {
          metrics.push(m);
          return this;
        },
        select() {
          return this;
        },
        eq() {
          return this;
        },
        abortSignal() {
          return this;
        },
        maybeSingle() {
          return { data: row };
        },
      };
    },
  };
  for (const flag of [
    "GLOBAL_CACHE",
    "VERIFIED_KNOWLEDGE",
    "CACHE_FEEDBACK",
    "MEMORY_CACHE",
    "CACHE_ANALYTICS",
    "SEMANTIC_CACHE",
  ])
    process.env["NEXUS_" + flag + "_ENABLED"] = "true";
  process.env.NEXUS_CACHE_STAGE = "100";
  process.env.NEXUS_CACHE_RECEIPT_SECRET = randomUUID();
  const run = (b = body) => cachedAnswer("A", b, new AbortController().signal);
  const semantic = {
    ...body,
    messages: [{ role: "user", content: f.variants[1] }],
  };
  for (const layer of ["L0", "L1", "L3"]) {
    const res = await (await run(layer === "L3" ? semantic : body)).json();
    assert.equal(res.cache.layer, layer);
    assert.equal(res.cache.credits, 0);
    assert.equal(res.cache.tokens, 0);
  }
  const sse = await run({ ...body, stream: true });
  const { consumeChatResponse, newChatResponseState } =
    await import("../lib/chat/response-transport.ts");
  const state = await consumeChatResponse(sse, newChatResponseState(), {
    onUsage() {
      throw Error("no billing");
    },
    onUpdate() {},
    onNotice() {},
  });
  assert.equal(state.content, f.answer);
  assert.equal(state.completionStatus, "complete");
  assert.match(state.model, /^verified\//);
  if (process.env.MEASURE_CACHE === "1") {
    for (const query of [body, semantic]) {
      const times = [];
      for (let i = 0; i < 500; i++) {
        const start = performance.now();
        const r = await run(query);
        assert.ok(r);
        times.push(performance.now() - start);
      }
      console.log("mock store P95 ms", times.sort((a, b) => a - b)[475]);
    }
  }
  assert.notEqual(receipt("A", row.id, 1), receipt("B", row.id, 1));
  assert.equal(await run({ ...body, funding: "personal_api" }), undefined);
  assert.ok(!JSON.stringify(metrics).includes(f.question));
  process.env.NEXUS_CACHE_STAGE = "shadow";
  assert.equal(await run(semantic), undefined);
  assert.ok(metrics.at(-1).shadow);
  process.env.NEXUS_CACHE_STAGE = "100";
  revision++;
  assert.equal(await run(), undefined);
  process.env.NEXUS_GLOBAL_CACHE_ENABLED = "false";
  assert.equal(await run(), undefined);
});

test("slow or failed analytics cannot block replies or grow the pending set",async()=>{
 const {scheduleMetric,metricStatus}=await import("../lib/cache/telemetry.ts");
 let release;
 const blocked=new Promise(resolve=>{release=resolve;});
 for(let i=0;i<100;i++)scheduleMetric(()=>blocked);
 assert.deepEqual(metricStatus(),{pending:16,dropped:84,failures:0});
 release();
 await blocked;
 scheduleMetric(async()=>{throw Error("fixture");});
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(metricStatus(),{pending:0,dropped:84,failures:1});
});

test("independently phrased bilingual cases favor safe misses",()=>{
 for(const [question,expected] of [
  ["TÜRKİYE’NİN BAŞKENTİ HANGİ ŞEHİR?","capital-tr"],
  ["What is the capital of Germany ?","capital-de"],
  ["Almancada elma ne demek?","apple-de"],
  ["Define photosynthesis.","photosynthesis"],
  ["What is 13 - 27?","math-13minus27"],["27 + 13 eder?","math-27plus13"],
  ["What is the capital of Georgia?"],["Türkiye’nin başkenti hangi şehir değil?"],
  ["What was Germany’s capital in 1942?"],["Almancada armut ne demek?"],
  ["Fotoğrafımdaki bitki fotosentez yapıyor mu?"],["What is 13 ÷ 27?"],
  ["What is photosynthesis? For my patient"],["13 + 27 euro kaçtır?"],
  ["What is the capital of Turkey? demo@example.invalid"]
 ])assert.equal(resolveFact(question)?.intent,expected,question);
});
test("closed capital grammar binds country and language, rejecting extra context",()=>{
 for(const [query,intent,lang] of [
  ["Türkiye Cumhuriyeti’nin başkenti hangi kenttir?","capital-tr","tr"],
  ["Almanya'nın başkenti nedir?","capital-de","tr"],
  ["Which city serves as Germany's capital?","capital-de","en"],
  ["Name the capital of Türkiye.","capital-tr","en"],
 ]){
  const fact=resolveFact(query);
  assert.equal(fact.intent,intent);
  assert.equal(fact.lang,lang);
  assert.equal(validateCandidate(fact,row),intent===f.intent&&lang===f.lang);
 }
 for(const text of ["Name the capital of Turkey in 1900.","Which city isn't Germany's capital?",
  "Türkiye'nin başkenti hangi şehir dosyama göre?","What is the capital of my country?","Almanya'nın başkenti nedir? Adresim", "Name the capital of Turkey and Germany."])
  assert.equal(resolveFact(text),undefined);
 for(const q of ["What is 12+4?", "12 + 4 kaçtır?"]){
  const fact=resolveFact(q);
  for(const alias of fact.variants)assert.equal(resolveFact(alias).lang,fact.lang);
 }
});
test("malformed rows fail closed and failed Redis writes keep database hits usable",async()=>{
 for(const patch of [{model:"stale"},{aliases:null},{aliases:[12]},{quality:"100"},{quality:101}]){
  assert.equal(validateCandidate(f,{...row,...patch}),false);
 }
 assert.equal(lookupSemanticMatch(f,[null,{candidate:null,score:1}],0.98),undefined);
 const prior=process.env.NEXUS_REDIS_RESPONSE_CACHE_ENABLED;
 process.env.NEXUS_REDIS_RESPONSE_CACHE_ENABLED="true";
 try{
  const result=await lookupExactMatch(f,f.question,"broken",row.id,1,false,async()=>row,async()=>{throw Error("offline");});
  assert.equal(result.layer,"L0");
 }finally{
  if(prior===undefined)delete process.env.NEXUS_REDIS_RESPONSE_CACHE_ENABLED;
  else process.env.NEXUS_REDIS_RESPONSE_CACHE_ENABLED=prior;
 }
});
