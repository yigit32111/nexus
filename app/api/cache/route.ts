import { consentApi, contributionVote, listContributions, reviewContribution } from "../../../lib/cache/contribution-api";
import { createClient } from "../../../utils/supabase/server";
import { createAdminClient } from "../../../utils/supabase/admin";
import { accountJson } from "../../../lib/core/account-http";
import { isCoreOwnerId } from "../../../lib/core/permissions";
import { readJsonLimited } from "../../../lib/core/request-guard";
import { FixedWindowRateGate } from "../../../lib/core/fixed-window-rate-gate";
import { validSpecialOrigin } from "../../../lib/providers/special-origin";
import {
  embedding,
  identity,
  resolveFact,
  ttl,
  vectorVersion,
} from "../../../lib/cache/catalog";
import { enabled, redis } from "../../../lib/cache/layers";
import { manualDraft, manualModel } from "../../../lib/cache/manual";
import { fields, receipt } from "../../../lib/cache/engine";
const gate = new FixedWindowRateGate(40);
const invalid = () => accountJson({ error: "invalid" }, 400);
async function handle(req: Request) {
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  if (!user || user.is_anonymous) return accountJson({}, 401);
  if (!gate.allow(user.id)) return accountJson({}, 429);
  const admin = isCoreOwnerId(user.id);
  if (
    req.method === "POST" &&
    !validSpecialOrigin(req, {
      NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
      RENDER_EXTERNAL_URL: process.env.RENDER_EXTERNAL_URL,
    })
  )
    return accountJson({}, 403);
  const parsed =
    req.method === "POST"
      ? await readJsonLimited(req, admin ? 16384 : 8192, 4000)
      : null;
  if (parsed && !parsed.ok) return invalid();
  const b = parsed?.value ?? {};
  if (!b || typeof b !== "object") return invalid();
  const { action, id, version } = b;
  const search = new URL(req.url).searchParams;
  const consent = req.method === "GET" ? search.get("scope")==="consent" : action==="contributionConsent";
  const voting = req.method==="POST" && (action==="vote" || action==="contributionVote");
  if (!voting && ((!admin && !consent) || req.headers.get("X-Nexus-Chat-Account") !== user.id))
    return accountJson({}, 403);
  const db = createAdminClient((url, o) =>
    fetch(url, { ...o, cache: "no-store", signal: AbortSignal.timeout(3500) }),
  );
  if (consent) return consentApi(db,user,req.method==="POST" ? b : undefined);
  if (action==="contributionVote") return contributionVote(db,user.id,b);
  if (action==="reviewContribution") return reviewContribution(db,b);
  if (req.method==="GET" && search.get("scope")==="review") return listContributions(db,search);
  const entries = () => db.from("nexus_cache_entries");
  const ok = (data: unknown) => accountJson({ data });
  if (req.method === "GET") {
    const [rows, policy, summary, versions, probe, vector] = await Promise.all([
      entries()
        .select(fields)
        .order("updated_at", { ascending: false })
        .limit(500),
      db.from("nexus_cache_policies").select("*").single(),
      db.rpc("nexus_cache_summary"),
      db
        .from("nexus_cache_versions")
        .select("snapshot")
        .order("created_at", { ascending: false })
        .limit(500),
      enabled("REDIS_RESPONSE_CACHE")
        ? redis(["GET", "nexus:public:v1:" + "0".repeat(64)])
        : undefined,
      db.rpc("nexus_cache_nearest", {
        q: JSON.stringify(embedding(resolveFact("5 + 5 kaçtır?")!)),
        language_code: "tr",
        model_version: vectorVersion,
      }),
    ]);
    if (rows.error || policy.error || summary.error || versions.error)
      return accountJson({}, 503);
    return ok({
      entries: rows.data,
      policy: policy.data,
      versions: versions.data.map((x) => x.snapshot),
      ...summary.data,
      health: {
        redis: probe !== undefined,
        vector: !vector.error,
        stage: process.env.NEXUS_CACHE_STAGE || "disabled",
        global: enabled("GLOBAL_CACHE") && enabled("VERIFIED_KNOWLEDGE"),
        semantic: enabled("SEMANTIC_CACHE"),
        analytics: enabled("CACHE_ANALYTICS"),
      },
    });
  }
  if (action === "vote") {
    if (
      !enabled("GLOBAL_CACHE") ||
      !enabled("CACHE_FEEDBACK") ||
      !Number.isInteger(version) ||
      typeof id !== "string" ||
      !b.signature ||
      b.signature === "off" ||
      receipt(user.id, id, version) !== b.signature
    )
      return accountJson({}, 403);
    if (
      !["helpful", "unhelpful", "wrong", "stale", "irrelevant"].includes(b.vote)
    )
      return invalid();
    const { data, error } = await db.rpc("nexus_cache_vote", {
      e: id,
      v: version,
      u: user.id,
      choice: b.vote,
    });
    if (error) return accountJson({}, 503);
    return data ? ok(true) : accountJson({}, 409);
  }
  if (action === "manualAudience") {
    if (
      (b.audience !== "owner" && b.audience !== "all") ||
      typeof b.epoch !== "string" ||
      !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(b.epoch)
    )
      return invalid();
    const { error } = await db
      .from("nexus_cache_policies")
      .update({ manual_audience: b.audience, epoch: crypto.randomUUID() })
      .eq("epoch", b.epoch)
      .select("id")
      .single();
    return error ? accountJson({}, error.code === "PGRST116" ? 409 : 503) : ok(true);
  }
  if (action === "policy") {
    if (
      typeof b.enabled !== "boolean" ||
      !b.ttl ||
      Object.entries(b.ttl).some(
        ([k, v]) =>
          !Object.hasOwn(ttl, k) ||
          !Number.isInteger(v) ||
          Number(v) < 1 ||
          Number(v) > 365,
      )
    )
      return invalid();
    const { error } = await db
      .from("nexus_cache_policies")
      .update({
        enabled: b.enabled,
        ttl: { ...ttl, ...b.ttl },
        epoch: crypto.randomUUID(),
      })
      .eq("epoch", b.epoch)
      .select("id")
      .single();
    return error ? accountJson({}, 409) : ok(true);
  }
  if (
    ((action === "category" && Object.hasOwn(ttl, b.category)) ||
      action === "expire") &&
    b.expected &&
    Object.keys(b.expected).length
  ) {
    const { data, error } = await db.rpc("nexus_cache_disable_category", {
      c: action === "expire" ? null : b.category,
      expected: b.expected,
    });
    return error ? accountJson({}, 409) : ok(data);
  }
  if (action === "saveManual") {
    const draft = manualDraft(b);
    if (!draft.value) return accountJson({ error: draft.error }, 400);
    if (b.publish !== true && b.publish !== false) return invalid();
    if (b.publish && b.reviewed !== true) return invalid();
    if (
      id !== undefined &&
      (typeof id !== "string" || !id || !Number.isInteger(version))
    )
      return invalid();
    // A zero vector keeps owner text out of cosine search. Only explicit
    // approval can replace a live answer. All lifecycle fields are server-set.
    const row = {
      ...draft.value,
      model: manualModel,
      category: "manual",
      source: "",
      lang: b.lang === "en" ? "en" : "tr",
      pinned: false,
      embedding: JSON.stringify(Array(32).fill(0)),
      status: b.publish ? "VERIFIED" : "PENDING_REVIEW",
      verified_at: b.publish ? new Date().toISOString() : null,
      verified_by: b.publish ? user.id : null,
      quality: b.publish ? 100 : 0,
      expires_at: null,
    };
    const { error } = await (
      id
        ? entries()
            .update(row)
            .eq("model", manualModel)
            .neq("status", "DELETED")
            .eq("id", id)
            .eq("version", version)
        : entries().insert({ ...row, intent: "manual-" + crypto.randomUUID() })
    )
      .select("id")
      .single();
    if (error?.code === "23505")
      return accountJson(
        {
          error:
            "Bu soru veya alternatiflerinden biri zaten kayıtlı. Mevcut kaydı düzenle.",
        },
        409,
      );
    return error
      ? accountJson({}, error.code === "PGRST116" ? 409 : 503)
      : ok(true);
  }
  if (action === "save") {
    const f = typeof b.question === "string" && resolveFact(b.question);
    if (
      !f ||
      b.answer !== f.answer ||
      b.source !== f.source ||
      !Array.isArray(b.aliases) ||
      b.aliases.length > 10 ||
      !b.aliases.every((a: unknown) => {
        const r = typeof a === "string" && resolveFact(a);
        return r && identity(r) === identity(f);
      })
    )
      return invalid();
    const row = {
      question: f.question,
      answer: f.answer,
      source: f.source,
      category: f.category,
      intent: f.intent,
      lang: f.lang,
      aliases: b.aliases,
      embedding: JSON.stringify(embedding(f)),
      model: vectorVersion,
      pinned: b.pinned === true,
      status: "PENDING_REVIEW",
      quality: 0,
      verified_at: null,
      expires_at: null,
      verified_by: null,
    };
    const { error } = await (
      id
        ? entries()
            .update(row)
            .eq("model", vectorVersion)
            .eq("id", id)
            .eq("version", version)
        : entries().insert(row)
    )
      .select("id")
      .single();
    return error ? accountJson({}, 409) : ok(true);
  }
  if (
    action === "status" &&
    ["VERIFIED", "DISABLED", "QUARANTINED", "REJECTED", "DELETED"].includes(
      b.status,
    )
  ) {
    const approval = b.status === "VERIFIED";
    if (approval) {
      const { data } = await entries()
        .select(fields)
        .eq("id", id)
        .eq("version", version)
        .single();
      const f = data && resolveFact(data.question);
      if (
        !f ||
        data.model !== vectorVersion ||
        data.status !== "PENDING_REVIEW" ||
        data.answer !== f.answer ||
        data.source !== f.source ||
        b.reviewed !== true
      )
        return invalid();
    }
    const { error } = await entries()
      .update({
        status: b.status,
        ...(approval
          ? {
              verified_by: user.id,
              verified_at: new Date().toISOString(),
              quality: 100,
            }
          : {}),
      })
      .eq("id", id)
      .eq("version", version)
      .select("id")
      .single();
    return error ? accountJson({}, 409) : ok(true);
  }
  return invalid();
}
export function GET(req: Request) {
  return handle(req).catch(() => accountJson({}, 503));
}
export function POST(req: Request) {
  return handle(req).catch(() => accountJson({}, 503));
}
