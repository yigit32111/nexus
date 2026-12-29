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
import { determineEligibility } from "./eligibility";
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
  const model = [
    "verified",
    r.id,
    r.version,
    Date.parse(r.verified_at),
    receipt(user, r.id, r.version),
    details ? 1 : 0,
  ].join("/");
  if (stream) {
    const frames = [
      { type: "response_model", model },
      { type: "content", text: r.answer },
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
      reply: r.answer,
      completionStatus: "complete",
      cache: {
        layer: hit.layer,
        verifiedAt: r.verified_at,
        source: r.source,
        credits: 0,
        tokens: 0,
      },
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
let vectorRetry = 0;
export async function cachedAnswer(
  user: string,
  body: Record<string, unknown>,
  signal: AbortSignal,
) {
  const stage = process.env.NEXUS_CACHE_STAGE ?? "disabled";
  if (
    !enabled("GLOBAL_CACHE") ||
    !enabled("VERIFIED_KNOWLEDGE") ||
    !(
      stage === "shadow" ||
      (stage === "internal" && isCoreOwnerId(user)) ||
      (["5", "25", "50", "100"].includes(stage) &&
        parseInt(digest(user).slice(0, 8), 16) % 100 < Number(stage))
    )
  )
    return;
  const start = performance.now(),
    shadow = stage === "shadow";
  const db = createAdminClient();
  const record = (layer: string, hit?: Hit) => {
    if (!enabled("CACHE_ANALYTICS")) return;
    scheduleMetric(async () => {
      const { error } = await db
      .from("nexus_cache_metrics")
      .insert({
        id: crypto.randomUUID(),
        layer,
        entry: hit?.row.id,
        shadow,
        ms: performance.now() - start,
        tokens: hit ? Math.ceil(hit.row.answer.length / 4) : 0,
      })
      .abortSignal(AbortSignal.timeout(1500));
      if (error) throw new Error("metric");
    });
  };
  if (determineEligibility(body) !== "PUBLIC_CACHEABLE") {
    record("bypass");
    return;
  }
  const raw = (body.messages as { content: string }[])[0].content;
  const f = resolveFact(raw);
  if (!f) return;
  const p = body.preferences as Record<string, unknown>;
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(450)]);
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
    if (
      [f.question, ...h.aliases].some(
        (a) => normalizeQuestion(a, f.lang) === normalizeQuestion(raw, f.lang),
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
