import "server-only";
import type { createAdminClient } from "../../utils/supabase/admin";
import { accountJson } from "../core/account-http";
import { publicQuestion, publishable } from "./contribution-policy";
import { contributionReceipt } from "./contributions";
import { digest } from "./layers";

type Database = ReturnType<typeof createAdminClient>;
type Body = Record<string, unknown>;
const invalid = () => accountJson({}, 400);
const ok = (data: unknown) => accountJson({ data });
const conflict = () => accountJson({}, 409);
const unavailable = () => accountJson({}, 503);
const uuid = (v: unknown): v is string =>
  typeof v === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
const validVersion = (v: unknown): v is number =>
  typeof v === "number" && Number.isSafeInteger(v) && v > 0;

export async function consentApi(db: Database, user: { id: string; created_at: string }, change?: Body) {
  if (!change) {
    const { data, error } = await db
      .from("nexus_contribution_grants")
      .select("id,enabled,notice_version")
      .eq("account_id", user.id)
      .maybeSingle();
    if (error) return unavailable();
    return ok({
      enabled: data?.notice_version === 1 && data.enabled === true,
      revision: data?.id ?? null,
      // New accounts see the notice on first authenticated use, including OAuth.
      prompt: !data && Date.parse(user.created_at) >= Date.parse("2027-01-02T09:16:41Z"),
    });
  }
  if (
    typeof change.enabled !== "boolean" ||
    change.noticeVersion !== 1 ||
    (change.revision !== null && !uuid(change.revision))
  )
    return invalid();
  const { data, error } = await db.rpc("nexus_contribution_consent", {
    p_user: user.id,
    p_previous: change.revision,
    p_enabled: change.enabled,
  });
  if (error) return unavailable();
  return data ? ok({ enabled: change.enabled, revision: data, prompt: false }) : conflict();
}

export async function contributionVote(db: Database, user: string, b: Body) {
  const { id, version, vote, signature } = b;
  if (
    !uuid(id) ||
    !validVersion(version) ||
    typeof vote !== "string" ||
    !["helpful", "unhelpful", "irrelevant", "wrong", "stale"].includes(vote)
  )
    return invalid();
  const row = await db
    .from("nexus_contributions")
    .select("vote_token")
    .eq("id", id)
    .eq("version", version)
    .eq("status", "approved")
    .maybeSingle();
  if (row.error) return unavailable();
  if (!row.data || signature !== contributionReceipt(row.data.vote_token, user, id, version))
    return accountJson({}, 403);
  const { data, error } = await db.rpc("nexus_contribution_vote", {
    p_id: id,
    p_user: user,
    p_version: version,
    p_vote: vote,
  });
  return error ? unavailable() : data ? ok(true) : conflict();
}

export async function listContributions(db: Database, search: URLSearchParams) {
  const status = search.get("status") ?? "pending",
    page = Number(search.get("page") ?? 0);
  if (
    !["pending", "quarantined", "approved"].includes(status) ||
    !Number.isSafeInteger(page) ||
    page < 0 ||
    page > 10000
  )
    return invalid();
  const { data, error, count } = await db
    .from("nexus_contributions")
    .select(
      "id,model_id,category,question,answer,status,version,created_at,expires_at,occurrences,hits",
      { count: "exact" },
    )
    .eq("status", status)
    .gt("expires_at", new Date().toISOString())
    .order("occurrences", { ascending: false })
    .order("created_at", { ascending: false })
    .order("id")
    .range(page * 10, page * 10 + 9);
  if (error || !data) return unavailable();
  return ok({
    count,
    entries: data.map((row) => ({ ...row, expected: publicQuestion(row.question)?.expected })),
  });
}

export async function reviewContribution(db: Database, b: Body) {
  const { decision, id, version } = b;
  if (!uuid(id) || !validVersion(version)) return invalid();
  const entries = () => db.from("nexus_contributions");
  if (decision === "remove" || decision === "reject") {
    const { data, error } = await entries()
      .delete()
      .eq("id", id)
      .eq("version", version)
      .in("status", decision === "remove" ? ["approved"] : ["pending", "quarantined"])
      .select("id")
      .maybeSingle();
    return error ? unavailable() : data ? ok(true) : conflict();
  }
  if (decision !== "approve" || b.reviewed !== true || typeof b.answer !== "string") return invalid();
  const { data: row, error } = await entries()
    .select("question,question_key")
    .eq("id", id)
    .eq("version", version)
    .in("status", ["pending", "quarantined"])
    .maybeSingle();
  if (error) return unavailable();
  if (!row) return conflict();
  const q = publicQuestion(row.question);
  if (!q || digest(q.key) !== row.question_key || !publishable(q, b.answer))
    return accountJson(
      {
        error:
          q?.expected !== undefined
            ? "Cevabı yalnızca doğru sayısal sonuç veya eşitlik olarak yaz."
            : "Soru veya cevap paylaşım koşullarına uymuyor.",
      },
      400,
    );
  const now = new Date();
  const update = await entries()
    .update({
      answer: b.answer.trim(),
      status: "approved",
      version: version + 1,
      vote_token: crypto.randomUUID(),
      approved_at: now.toISOString(),
      expires_at: new Date(+now + 180 * 86400000).toISOString(),
    })
    .eq("id", id)
    .eq("version", version)
    .gt("expires_at", now.toISOString())
    .in("status", ["pending", "quarantined"])
    .select("id")
    .maybeSingle();
  return update.error ? unavailable() : update.data ? ok(true) : conflict();
}
