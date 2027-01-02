import "server-only";
import { scheduleMetric } from "./telemetry";
import { createHmac } from "node:crypto";
import { createAdminClient } from "../../utils/supabase/admin";
import { isCoreOwnerId } from "../core/permissions";
import {
  embedding,
  normalizeQuestion,
  resolveFact,
  vectorVersion,
  type Entry,
} from "./catalog";
import { ownerQuestion, standaloneQuestion } from "./eligibility";
import { manualDraft, manualKey, manualModel, renderAnswer } from "./manual";
import {
  digest,
  enabled,
  lookupExactMatch,
  lookupSemanticMatch,
  type Hit,
} from "./layers";
export function receipt(uid: string, id: string, v: number) {
  const secret = process.env.NEXUS_CACHE_RECEIPT_SECRET;
  return enabled("CACHE_FEEDBACK") && secret && secret.length >= 32
    ? createHmac("sha256", secret)
        .update([uid, id, v].join("/"))
        .digest("hex")
        .slice(0, 32)
    : "off";
}
export const fields =
  "id,intent,lang,category,question,answer,source,aliases,pinned,status,verified_at,expires_at,quality,version,model";
function response(hit: Hit, user: string, details: boolean, stream: boolean) {
  const r = hit.row;
  const model =
    [
      "verified",
      r.id,
      r.version,
      Date.parse(r.verified_at),
      receipt(user, r.id, r.version),
      details ? 1 : 0,
    ].join("/") + (r.model === manualModel ? "/manual" : "");
  return quickResponse(model, r.answer, stream, {
    layer: hit.layer,
    verifiedAt: r.verified_at,
    ...(r.model === manualModel ? { origin: "manual" } : { source: r.source }),
  });
}

export function quickResponse(model: string, answer: string, stream: boolean, metadata: Record<string,unknown>) {
  if (stream) {
    const frames = [
      { type: "response_model", model },
      { type: "content", text: answer },
      { type: "completion_status", status: "complete" },
    ];
    return new Response(
      frames.map((x) => "data: " + JSON.stringify(x) + "\n\n").join("") +
        "data: [DONE]\n\n",
      {
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "private, no-store",
        },
      },
    );
  }
  return Response.json(
    {
      model,
      reply: answer,
      completionStatus: "complete",
      cache: {
        ...metadata,
        credits: 0,
        tokens: 0,
      },
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
// Match locally. No unrecognized question, digest or vector from the user's
// message goes to the shared store. Only the selected id/version leaves here.
async function ownerAnswer(
  db: ReturnType<typeof createAdminClient>,
  raw: string,
  owner: boolean,
  signal: AbortSignal,
): Promise<Hit | undefined> {
  const key = manualKey(raw);
  if (!key) return;
  const active = () =>
    db.from(owner ? "nexus_cache_manual_active" : "nexus_cache_manual_shared");
  const { data, error } = await active()
    .select("id,version,manual_keys")
    .abortSignal(signal);
  if (error || signal.aborted || !data) return;
  const matches = data.filter(
    (row) => Array.isArray(row.manual_keys) && row.manual_keys.includes(key),
  );
  if (matches.length !== 1) return;
  const { id, version } = matches[0];
  const lookup = await active()
    .select(fields)
    .eq("id", id)
    .eq("version", version)
    .abortSignal(signal)
    .maybeSingle();
  const row = lookup.data as Entry | null;
  if (
    lookup.error ||
    signal.aborted ||
    !row ||
    row.id !== id ||
    row.version !== version ||
    row.model !== manualModel ||
    row.status !== "VERIFIED" ||
    row.category !== "manual" ||
    row.source !== "" ||
    !(
      row.quality >= 95 &&
      Date.parse(row.verified_at) <= Date.now() &&
      Date.parse(row.expires_at) > Date.now()
    )
  )
    return;
  const draft = manualDraft(row).value;
  if (!draft?.manual_keys.includes(key)) return;
  return { layer: "L0", row: { ...row, answer: renderAnswer(draft.answer) } };
}

let vectorRetry = 0;
export async function cachedAnswer(
  user: string,
  body: Record<string, unknown>,
  signal: AbortSignal,
) {
  const stage = process.env.NEXUS_CACHE_STAGE ?? "disabled";
  // The authenticated id selects the view for BOTH reads. The client marker
  // can request an exact match but can never opt into the owner-only view.
  const owner = isCoreOwnerId(user);
  const exact = ownerQuestion(body);
  const catalog =
    enabled("GLOBAL_CACHE") &&
    enabled("VERIFIED_KNOWLEDGE") &&
    (stage === "shadow" ||
      (stage === "internal" && owner) ||
      (["5", "25", "50", "100"].includes(stage) &&
        parseInt(digest(user).slice(0, 8), 16) % 100 < Number(stage)));
  if (!exact && !catalog) return;
  const start = performance.now();
  const shadow = stage === "shadow";
  const db = createAdminClient();
  const record = (layer: string, hit?: Hit, shadowMode = shadow) => {
    if (!enabled("CACHE_ANALYTICS")) return;
    scheduleMetric(async () => {
      const { error } = await db
        .from("nexus_cache_metrics")
        .insert({
          id: crypto.randomUUID(),
          layer,
          entry: hit?.row.id,
          shadow: shadowMode,
          ms: performance.now() - start,
          tokens: hit ? Math.ceil(hit.row.answer.length / 4) : 0,
        })
        .abortSignal(AbortSignal.timeout(1500));
      if (error) throw new Error("metric");
    });
  };
  const match = standaloneQuestion(body);
  const raw = exact || (match.scope === "STANDALONE" ? match.raw : undefined);
  if (!raw) {
    record("bypass");
    return;
  }
  const p = body.preferences as Record<string, unknown>;
  const deadline = AbortSignal.any([
    signal,
    AbortSignal.timeout(exact && owner ? 1500 : 450),
  ]);
  const manual = await ownerAnswer(db, raw, owner, deadline);
  if (manual && !deadline.aborted) {
    // Legacy catalog-only clients keep their shadow behavior.
    const manualShadow = !exact && shadow;
    record(manual.layer, manual, manualShadow);
    if (!manualShadow)
      return response(
        manual,
        user,
        p.quickDetails !== false,
        body.stream === true,
      );
    return;
  }
  // Manual audience never widens semantic matching or catalog eligibility.
  if (!catalog || match.scope !== "STANDALONE") return;
  const f = resolveFact(raw);
  if (!f || deadline.aborted) {
    record("bypass");
    return;
  }
  const head = async () =>
    (
      await db
        .rpc("nexus_cache_head", { i: f.intent, l: f.lang })
        .abortSignal(deadline)
        .maybeSingle()
    ).data as {
      id: string;
      version: number;
      epoch: string;
      aliases: string[];
      pinned: boolean;
    } | null;
  const h = await head();
  let hit: Hit | undefined;
  if (h) {
    const normalized = normalizeQuestion(raw, f.lang);
    if (
      [f.question, ...h.aliases].some(
        (a) => normalizeQuestion(a, f.lang) === normalized,
      )
    ) {
      hit = await lookupExactMatch(
        f,
        raw,
        h.epoch,
        h.id,
        h.version,
        h.pinned,
        async () => {
          const { data } = await db
            .from("nexus_cache_entries")
            .select(fields)
            .eq("id", h.id)
            .eq("version", h.version)
            .abortSignal(AbortSignal.timeout(220))
            .maybeSingle();
          return data as Entry | undefined;
        },
      );
    } else if (
      p.quickSemantic === true &&
      enabled("SEMANTIC_CACHE") &&
      Date.now() >= vectorRetry
    ) {
      const { data, error } = await db
        .rpc("nexus_cache_nearest", {
          q: JSON.stringify(embedding(f)),
          language_code: f.lang,
          model_version: vectorVersion,
        })
        .abortSignal(deadline);
      if (error) vectorRetry = Date.now() + 15000;
      else
        hit = lookupSemanticMatch(
          f,
          data ?? [],
          Number(process.env.NEXUS_CACHE_SEMANTIC_THRESHOLD ?? 0.98),
        );
    }
  }
  if (
    !hit ||
    !h ||
    hit.row.id !== h.id ||
    hit.row.version !== h.version ||
    deadline.aborted
  ) {
    record("miss");
    return;
  }
  const current = await head();
  if (
    !current ||
    current.id !== h.id ||
    current.version !== h.version ||
    current.epoch !== h.epoch ||
    deadline.aborted
  )
    return;
  record(hit.layer, hit);
  if (!shadow && !signal.aborted && Date.parse(hit.row.expires_at) > Date.now())
    return response(hit, user, p.quickDetails !== false, body.stream === true);
}
